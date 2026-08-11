import { useWindowDimensions, type ViewStyle } from 'react-native';

// The app is phone-first and stays exactly as it was below WIDE — every
// value here is opt-in above a breakpoint, so nothing about the narrow
// layout changes.
//
// WIDE (tablet portrait / a half-screen browser window) is where a single
// column of phone-width content starts floating in a sea of empty space, so
// content gets centered and allowed to breathe a little.
//
// TWO_COLUMN (a real desktop window) is where there's genuinely room for two
// readable columns side by side; below it, splitting would just make two
// cramped ones.
export const WIDE_BREAKPOINT = 760;
export const TWO_COLUMN_BREAKPOINT = 1120;

// Deliberately not "as wide as the window": a 1600px-wide line of text is
// unreadable, and these screens are lists of short rows. The wide column is
// about a comfortable reading measure plus room for the two-column split.
const WIDE_MAX_WIDTH = 680;
const TWO_COLUMN_MAX_WIDTH = 1100;

export type ResponsiveLayout = {
  width: number;
  isWide: boolean;
  isTwoColumn: boolean;
  // Drop this onto a ScrollView's contentContainerStyle (or any block that
  // otherwise stretches edge to edge) to cap and center it. Null on phones,
  // so the narrow layout is untouched by construction rather than by
  // matching numbers.
  //
  // This is the single-column cap — a reading measure. Use it everywhere
  // except the two screens that actually split.
  contentWidthStyle: ViewStyle | null;
  // The wider cap, for screens that put two columns side by side above
  // TWO_COLUMN_BREAKPOINT (the Shift screen, the calendar's day grid).
  // Below that breakpoint it's identical to contentWidthStyle, because a
  // screen that isn't splitting has no more use for 1100px than any other.
  splitContentWidthStyle: ViewStyle | null;
};

export function useResponsiveLayout(): ResponsiveLayout {
  const { width } = useWindowDimensions();
  const isWide = width >= WIDE_BREAKPOINT;
  const isTwoColumn = width >= TWO_COLUMN_BREAKPOINT;

  const cap = (maxWidth: number): ViewStyle => ({
    width: '100%',
    maxWidth,
    alignSelf: 'center',
  });

  return {
    width,
    isWide,
    isTwoColumn,
    contentWidthStyle: isWide ? cap(WIDE_MAX_WIDTH) : null,
    splitContentWidthStyle: isWide
      ? cap(isTwoColumn ? TWO_COLUMN_MAX_WIDTH : WIDE_MAX_WIDTH)
      : null,
  };
}

// Modals/sheets have the same problem in reverse: a bottom sheet pinned to
// the bottom of a 1600px window is a very long, very thin strip. Capping it
// narrower than the page column keeps it feeling like a sheet.
const SHEET_MAX_WIDTH = 560;

export function useSheetWidthStyle(): ViewStyle | null {
  const { width } = useWindowDimensions();
  if (width < WIDE_BREAKPOINT) return null;
  return { width: '100%', maxWidth: SHEET_MAX_WIDTH, alignSelf: 'center' };
}
