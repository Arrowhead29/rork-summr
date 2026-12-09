import { createContext } from 'react';

/**
 * Settings is in two panes (the open Duo): the menu is the left pane, drawn by
 * Settings' layout, and the pages open in the right one. The menu's own route
 * then has nothing to show but a note to pick something.
 */
export const SettingsPanes = createContext(false);
