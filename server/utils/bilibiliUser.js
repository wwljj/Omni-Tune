const axios = require('axios');

const BILIBILI_NAV_URL = 'https://api.bilibili.com/x/web-interface/nav';
const NAV_REQUEST_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  Referer: 'https://www.bilibili.com/',
};

const normalizeBilibiliUserInfo = (payload = {}) => {
  const { uname, face, mid, level_info, vipStatus } = payload;

  return {
    uid: mid,
    username: uname,
    avatar: face,
    level: level_info?.current_level || 0,
    isVip: vipStatus || false,
  };
};

const fetchBilibiliUserInfoByCookie = async (cookie) => {
  if (!cookie) {
    return null;
  }

  const response = await axios.get(BILIBILI_NAV_URL, {
    headers: {
      ...NAV_REQUEST_HEADERS,
      Cookie: cookie,
    },
    timeout: 10000,
  });

  if (response.data?.code === 0 && response.data?.data?.isLogin) {
    return normalizeBilibiliUserInfo(response.data.data);
  }

  return null;
};

module.exports = {
  fetchBilibiliUserInfoByCookie,
  normalizeBilibiliUserInfo,
};
