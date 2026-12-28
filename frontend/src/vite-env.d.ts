/// <reference types="vite/client" />

declare const __SCRIPTCUT_PRODUCT_VERSION__: string;

interface ElectronAPI {
  openFile: (options?: Record<string, unknown>) => Promise<string | null>;
  openDirectory: (options?: Record<string, unknown>) => Promise<string | null>;
  saveFile: (options?: Record<string, unknown>) => Promise<string | null>;
  saveTextFile: (filename: string, content: string) => Promise<string | null>;
  openProject: () => Promise<string | null>;
  openSampleProject: () => Promise<unknown>;
  getBackendUrl: () => Promise<string>;
  getBackendFileUrl: (path: string) => Promise<string>;
  getStartupStatus: () => Promise<{
    backendError: string;
    backendState: 'idle' | 'starting' | 'ready' | 'error';
  }>;
  getAppInfo: () => Promise<{
    version: string;
    platform: string;
    arch: string;
    packaged: boolean;
    electron: string;
  }>;
  quit: () => Promise<boolean>;
  encryptString: (data: string) => Promise<string>;
  decryptString: (encrypted: string) => Promise<string>;
  readProjectFile: (path: string) => Promise<string>;
  writeProjectFile: (path: string, content: string) => Promise<boolean>;
  writeClipManifest: (path: string, content: string) => Promise<boolean>;
  revealPath: (path: string) => Promise<boolean>;
  openPath: (path: string) => Promise<boolean | string>;
}

interface Window {
  electronAPI?: ElectronAPI;
}
