const logger = require('./logger');

const NORMALIZATION_JOB_PRIORITY = Object.freeze({
  BACKGROUND: -10,
  DEFAULT: 0,
  STREAM: 100,
  PREPARE: 200,
  REPAIR: 300,
});
const NORMALIZATION_INTERACTIVE_CONCURRENCY = Math.max(
  1,
  Number(process.env.OMNITUNE_NORMALIZATION_INTERACTIVE_CONCURRENCY) || 1
);
const NORMALIZATION_BACKGROUND_CONCURRENCY = Math.max(
  1,
  Number(process.env.OMNITUNE_NORMALIZATION_BACKGROUND_CONCURRENCY) || 1
);
const pendingJobMap = new Map();
const jobQueue = [];
let runningInteractiveCount = 0;
let runningBackgroundCount = 0;

const normalizePriority = (value) => {
  const numericPriority = Number(value);
  return Number.isFinite(numericPriority)
    ? numericPriority
    : NORMALIZATION_JOB_PRIORITY.DEFAULT;
};

const insertQueuedJob = (job) => {
  const insertIndex = jobQueue.findIndex(
    (queuedJob) => queuedJob.priority < job.priority
  );

  if (insertIndex === -1) {
    jobQueue.push(job);
    return;
  }

  jobQueue.splice(insertIndex, 0, job);
};

const reorderQueuedJob = (job) => {
  const queueIndex = jobQueue.indexOf(job);
  if (queueIndex === -1) {
    return;
  }

  jobQueue.splice(queueIndex, 1);
  insertQueuedJob(job);
};

const isInteractivePriority = (priority) =>
  priority > NORMALIZATION_JOB_PRIORITY.DEFAULT;

const findQueuedJobIndex = (matcher) => jobQueue.findIndex(matcher);

const takeQueuedJob = (matcher) => {
  const queueIndex = findQueuedJobIndex(matcher);
  if (queueIndex === -1) {
    return null;
  }

  const [nextJob] = jobQueue.splice(queueIndex, 1);
  return nextJob || null;
};

const finalizeJob = (job) => {
  if (job.lane === 'interactive') {
    runningInteractiveCount = Math.max(0, runningInteractiveCount - 1);
  } else {
    runningBackgroundCount = Math.max(0, runningBackgroundCount - 1);
  }

  pendingJobMap.delete(job.key);
  pumpQueue();
};

const runJob = (job, lane) => {
  if (!job) {
    return false;
  }

  job.started = true;
  job.lane = lane;

  if (lane === 'interactive') {
    runningInteractiveCount += 1;
  } else {
    runningBackgroundCount += 1;
  }

  Promise.resolve()
    .then(() => job.runner())
    .then((result) => {
      job.resolve(result);
    })
    .catch((error) => {
      job.reject(error);
    })
    .finally(() => {
      finalizeJob(job);
    });

  return true;
};

const pumpQueue = () => {
  let scheduledAnyJob = false;

  while (jobQueue.length > 0) {
    let scheduledInPass = false;

    if (runningInteractiveCount < NORMALIZATION_INTERACTIVE_CONCURRENCY) {
      const interactiveJob = takeQueuedJob((queuedJob) =>
        isInteractivePriority(queuedJob.priority)
      );
      scheduledInPass =
        runJob(interactiveJob, 'interactive') || scheduledInPass;
    }

    if (runningBackgroundCount < NORMALIZATION_BACKGROUND_CONCURRENCY) {
      const backgroundJob = takeQueuedJob(
        (queuedJob) => !isInteractivePriority(queuedJob.priority)
      );
      scheduledInPass = runJob(backgroundJob, 'background') || scheduledInPass;
    }

    if (!scheduledInPass) {
      break;
    }

    scheduledAnyJob = true;
  }

  if (!scheduledAnyJob) {
    return;
  }
};

const enqueueNormalizationJob = (key, runner, options = {}) => {
  const normalizedKey = String(key || '').trim();
  if (!normalizedKey) {
    return Promise.reject(new Error('缺少标准化任务 key'));
  }

  const requestedPriority = normalizePriority(options.priority);
  const existingJob = pendingJobMap.get(normalizedKey);
  if (existingJob) {
    if (!existingJob.started && requestedPriority > existingJob.priority) {
      existingJob.priority = requestedPriority;
      reorderQueuedJob(existingJob);

      if (options.log !== false) {
        logger.debug(
          `[normalizationQueue] 已提升任务优先级: ${normalizedKey} -> ${requestedPriority}`
        );
      }
    }

    return existingJob.promise;
  }

  const job = {
    key: normalizedKey,
    runner,
    resolve: null,
    reject: null,
    started: false,
    priority: requestedPriority,
    promise: null,
  };

  const jobPromise = new Promise((resolve, reject) => {
    job.resolve = resolve;
    job.reject = reject;
  });
  job.promise = jobPromise;

  pendingJobMap.set(normalizedKey, job);
  insertQueuedJob(job);

  if (options.log !== false) {
    logger.debug(
      `[normalizationQueue] 已加入任务: ${normalizedKey} (priority=${requestedPriority})`
    );
  }

  pumpQueue();
  return jobPromise;
};

const hasPendingNormalizationJob = (key) =>
  pendingJobMap.has(String(key || '').trim());

module.exports = {
  enqueueNormalizationJob,
  hasPendingNormalizationJob,
  NORMALIZATION_JOB_PRIORITY,
};
