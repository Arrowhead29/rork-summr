jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(), notificationAsync: jest.fn(), selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native');
  return { LinearGradient: View };
});
// The native pieces of scanning: a picker that "chooses" a screenshot, and a
// text reader that returns what Vision would have read off it.
global.__SLIP_LINES__ = [];
jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///tmp/slip.png' }] })),
}));
jest.mock('expo-text-extractor', () => ({
  isSupported: true,
  extractTextFromImage: jest.fn(async () => global.__SLIP_LINES__),
}), { virtual: false });

// Gesture handler's native side, mocked for tests (swipe to settle).
require('react-native-gesture-handler/jestSetup');
// Gesture handler 3 throws when a GestureDetector has no GestureHandlerRootView
// above it. The app's root layout and each sheet have one; the tests render a
// screen on its own, so the check is switched off here.
for (const dir of ['src', 'lib/module']) {
  jest.mock(`react-native-gesture-handler/${dir}/v3/detectors/useEnsureGestureHandlerRootView`, () => ({
    useEnsureGestureHandlerRootView: () => undefined,
  }));
}

// expo-file-system's File, Directory and Paths, pretend and in memory: enough
// for backups. `__files` is the store, for tests to look in and to clear.
jest.mock('expo-file-system', () => {
  const files = new Map();
  const dirs = new Set(['file:///document', 'file:///cache']);
  const toUri = parts => {
    const joined = parts.map(p => (typeof p === 'string' ? p : p.uri)).join('/');
    return `file:///${joined.replace(/^file:\/+/, '').replace(/\/+/g, '/').replace(/\/$/, '')}`;
  };
  class File {
    constructor(...parts) { this.uri = toUri(parts); }
    get name() { return this.uri.split('/').pop(); }
    get exists() { return files.has(this.uri); }
    get size() { return (files.get(this.uri) || '').length; }
    create(options = {}) {
      if (files.has(this.uri) && !options.overwrite) throw new Error(`${this.uri} exists`);
      files.set(this.uri, '');
    }
    write(content) { files.set(this.uri, String(content)); }
    async text() {
      if (!files.has(this.uri)) throw new Error(`${this.uri} is missing`);
      return files.get(this.uri);
    }
    textSync() {
      if (!files.has(this.uri)) throw new Error(`${this.uri} is missing`);
      return files.get(this.uri);
    }
    delete() { files.delete(this.uri); }
  }
  class Directory {
    constructor(...parts) { this.uri = toUri(parts); }
    get exists() { return dirs.has(this.uri); }
    create() { dirs.add(this.uri); }
    list() {
      const prefix = `${this.uri}/`;
      return [...files.keys()]
        .filter(u => u.startsWith(prefix) && !u.slice(prefix.length).includes('/'))
        .map(u => new File(u));
    }
  }
  const Paths = {
    get document() { return new Directory('file:///document'); },
    get cache() { return new Directory('file:///cache'); },
  };
  return { File, Directory, Paths, __files: files };
});
