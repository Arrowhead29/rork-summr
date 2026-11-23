import { useEffect } from 'react';
import { NativeModule, requireOptionalNativeModule } from 'expo';

/** A quick action: pressing and holding the app's icon on the home screen. */
export interface QuickAction {
  id: string;
  title: string;
  subtitle?: string;
  /** `symbol:` and an SF Symbol's name, e.g. `symbol:plus.circle`. */
  icon?: string;
}

type Events = { onQuickAction: (action: QuickAction) => void };

declare class QuickActionsModule extends NativeModule<Events> {
  setItems(items: QuickAction[]): Promise<void>;
  /** Starts sending actions; resolves with the one that opened the app, if one did. */
  start(): Promise<QuickAction | null>;
}

/**
 * The native side is ios/QuickActionsModule.swift. Null in any build without
 * it compiled in: Expo Go, the web, or an install from before it was added.
 */
const Native = requireOptionalNativeModule<QuickActionsModule>('QuickActions');

/** The actions shown on the app's icon. */
export async function setItems(items: QuickAction[]): Promise<void> {
  await Native?.setItems(items);
}

/**
 * Calls `onAction` with the action that opened the app, if one did, and with
 * each one after. Keep `onAction` the same function, or the listener is
 * swapped each render.
 */
export function useQuickActionCallback(onAction: (action: QuickAction) => void) {
  useEffect(() => {
    if (!Native) return;
    let live = true;
    const sub = Native.addListener('onQuickAction', action => {
      if (live) onAction(action);
    });
    Native.start().then(
      action => {
        if (live && action) onAction(action);
      },
      () => undefined,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, [onAction]);
}
