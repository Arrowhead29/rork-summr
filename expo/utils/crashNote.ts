import { Alert } from 'react-native';
import { File, Paths } from 'expo-file-system';

/**
 * If the app is ever brought down by an error in its own code, what the error
 * said is kept, and shown once the next time the app opens: something to
 * screenshot and send, rather than a closed app and nothing to go on.
 *
 * It's written as the app goes down, so it has to be written there and then:
 * File.write is synchronous.
 */
const NAME = 'last-crash.json';

interface Note {
  at: string;
  message: string;
  stack: string;
}

let installed = false;

export function installCrashNote() {
  if (installed) return;
  installed = true;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const EU = (globalThis as any).ErrorUtils;
  if (!EU?.getGlobalHandler || !EU?.setGlobalHandler) return;
  const previous = EU.getGlobalHandler();
  EU.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    if (isFatal) {
      try {
        const e = error as { message?: unknown; stack?: unknown } | null;
        const note: Note = {
          at: new Date().toISOString(),
          message: String(e?.message ?? error),
          stack: String(e?.stack ?? '').split('\n').slice(0, 12).join('\n'),
        };
        const file = new File(Paths.document, NAME);
        file.create({ overwrite: true });
        file.write(JSON.stringify(note));
      } catch {
        // Nothing more can be done from here.
      }
    }
    previous?.(error, isFatal);
  });
}

/** Shows the last crash's error, once, and forgets it. */
export function showCrashNote() {
  try {
    const file = new File(Paths.document, NAME);
    if (!file.exists) return;
    const note = JSON.parse(file.textSync()) as Note;
    file.delete();
    Alert.alert(
      'Summr closed unexpectedly',
      `Last time, it stopped on this error. A screenshot of it helps fix it.\n\n${note.message}\n\n${note.stack}`,
    );
  } catch {
    // An unreadable note is no use to anyone.
  }
}
