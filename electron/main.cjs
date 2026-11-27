const { app, BrowserWindow } = require("electron");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");

const DEV_URL = "http://localhost:5173";
const DESKTOP_PORT = 3210;
const DESKTOP_URL = `http://127.0.0.1:${DESKTOP_PORT}`;
const SERVER_TIMEOUT_MS = 120000;
const projectRoot = path.join(__dirname, "..");
let devServerProcess;
let appServerProcess;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isServerUp(url) {
  return new Promise((resolve) => {
    const request = http.get(url, (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(3000, () => {
      request.destroy();
      resolve(false);
    });
  });
}

function stopChildProcess(child) {
  if (!child || child.killed) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
      stdio: "ignore",
      shell: false,
    });
    return;
  }
  child.kill();
}

async function waitForServer(url, timeoutMs, message) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await isServerUp(url)) return;
    await wait(1000);
  }
  throw new Error(message);
}

async function ensureDevServer() {
  if (await isServerUp(DEV_URL)) return;

  if (!devServerProcess) {
    devServerProcess = spawn("npm", ["run", "dev"], {
      cwd: projectRoot,
      env: { ...process.env, INVENTORY_DESKTOP: "1" },
      stdio: "inherit",
      shell: process.platform === "win32",
    });

    devServerProcess.on("exit", (code) => {
      devServerProcess = undefined;
      if (code && code !== 0) {
        console.error(`Dev server exited with code ${code}`);
      }
    });
  }

  await waitForServer(
    DEV_URL,
    SERVER_TIMEOUT_MS,
    `Dev server did not start at ${DEV_URL} within ${SERVER_TIMEOUT_MS / 1000}s. Run "npm run dev" and check for errors.`,
  );
}

async function ensurePackagedServer() {
  if (await isServerUp(DESKTOP_URL)) return;

  if (!appServerProcess) {
    const serverEntry = path.join(process.resourcesPath, "app-output", "server", "index.mjs");
    appServerProcess = spawn(process.execPath, [serverEntry], {
      cwd: path.dirname(serverEntry),
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        HOST: "127.0.0.1",
        PORT: String(DESKTOP_PORT),
        NODE_ENV: "production",
        INVENTORY_DESKTOP: "1",
      },
      stdio: "inherit",
    });

    appServerProcess.on("exit", (code) => {
      appServerProcess = undefined;
      if (code && code !== 0) {
        console.error(`Packaged app server exited with code ${code}`);
      }
    });
  }

  await waitForServer(
    DESKTOP_URL,
    SERVER_TIMEOUT_MS,
    `Desktop app server did not start at ${DESKTOP_URL} within ${SERVER_TIMEOUT_MS / 1000}s.`,
  );
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 650,
    title: "Inventory Management Software",
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.once("ready-to-show", () => win.show());

  if (app.isPackaged) {
    await ensurePackagedServer();
    await win.loadURL(DESKTOP_URL);
    return;
  }

  await ensureDevServer();
  await win.loadURL(DEV_URL);
}

app.whenReady().then(async () => {
  try {
    await createWindow();
  } catch (error) {
    console.error("Failed to open Electron window:", error);
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow().catch((error) => {
      console.error("Failed to recreate Electron window:", error);
    });
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  stopChildProcess(devServerProcess);
  stopChildProcess(appServerProcess);
});