export interface EnvConfig {
  apiBaseUrl: string;
  timeout: number;
  debug: boolean;
}

const DEVELOPMENT_CONFIG: EnvConfig = {
  apiBaseUrl: 'http://127.0.0.1:8000/api/v1',
  timeout: 15000,
  debug: true,
};

const PRODUCTION_CONFIG: EnvConfig = {
  apiBaseUrl: 'https://campus-specimen-api-366572-12-1332033480.sh.run.tcloudbase.com/api/v1',
  timeout: 15000,
  debug: false,
};

export function getEnvConfig(): EnvConfig {
  try {
    const accountInfo = wx.getAccountInfoSync();
    const envVersion = accountInfo?.miniProgram?.envVersion;
    if (envVersion === 'trial' || envVersion === 'release') {
      return PRODUCTION_CONFIG;
    }
  } catch {
    // Fallback to development config in simulator or older runtimes
  }
  return DEVELOPMENT_CONFIG;
}

export const ENV = getEnvConfig();
