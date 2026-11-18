// Node 24's os.userInfo() fails with ENOMEM in this Windows sandbox. tsx uses
// that value only to name its temporary directory when process.geteuid is absent.
const os = require("node:os");
const nativeUserInfo = os.userInfo.bind(os);

os.userInfo = (...args) => {
  try {
    return nativeUserInfo(...args);
  } catch (error) {
    if (error?.code !== "ENOMEM" && error?.info?.code !== "ENOMEM") throw error;
    console.warn(
      "[tsx test environment] os.userInfo() returned ENOMEM; using USERNAME only for tsx temporary-directory naming."
    );
    return {
      username: process.env.USERNAME || process.env.USER || "campusos-test",
      uid: -1,
      gid: -1,
      shell: null,
      homedir: os.homedir(),
    };
  }
};
