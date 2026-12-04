/// <reference types="vite/client" />

interface RuntimeConfig {
  API_BASE_URL?: string;
}

declare global {
  interface Window {
    __CONFIG__?: RuntimeConfig;
    __MSW_ACTIVE__?: boolean;
  }
}

export {};
