const getSessionUserId = (req) => {
  const sessionUser = req?.omniTuneSession?.userInfo;
  return String(sessionUser?.uid || sessionUser?.mid || sessionUser?.id || '').trim();
};

const getHeaderUserId = (req) =>
  String(req?.headers?.['x-user-id'] || '').trim();

const resolveAuthorizedUserId = (
  req,
  res,
  { requireUserId = false } = {}
) => {
  const sessionUserId = getSessionUserId(req);
  const headerUserId = getHeaderUserId(req);

  if (sessionUserId && headerUserId && sessionUserId !== headerUserId) {
    if (res) {
      res.status(403).json({ error: '账号校验失败，请刷新登录状态后重试' });
    }
    return null;
  }

  const resolvedUserId = sessionUserId || headerUserId || '';

  if (requireUserId && !resolvedUserId) {
    if (res) {
      res.status(400).json({ error: '缺少用户ID' });
    }
    return null;
  }

  return resolvedUserId;
};

module.exports = {
  getSessionUserId,
  resolveAuthorizedUserId,
};
