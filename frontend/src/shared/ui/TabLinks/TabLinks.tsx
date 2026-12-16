import Close from '@mui/icons-material/Close';
import Menu from '@mui/icons-material/Menu';
import Box from '@mui/material/Box';
import { alpha, type Breakpoint } from '@mui/material/styles';
import { type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { focusRing, transition } from '@/shared/theme';
import { brandEdgeAlpha, motion } from '@/shared/theme/tokens';
import { Button } from '../Button/Button';
import { Collapsible } from '../Collapsible/Collapsible';

const ACTIVE_LINE = 3;

export interface TabLink<Key extends string> {
  key: Key;
  label: string;
  to: string;
}

export interface TabLinksProps<Key extends string> {
  label: string;
  links: readonly TabLink<Key>[];
  active: NoInfer<Key> | null;
  currentPath?: string;
  menuBelow?: Breakpoint;
}

interface Line {
  left: number;
  width: number;
}

function currentOf(to: string, currentPath: string | undefined): 'page' | 'true' {
  return currentPath === undefined || currentPath === to ? 'page' : 'true';
}

function useActiveLine(list: RefObject<HTMLUListElement | null>, active: string | null) {
  const [line, setLine] = useState<Line | null>(null);
  const [slides, setSlides] = useState(false);

  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const measure = () => {
      const link = element.querySelector<HTMLElement>('[aria-current]');
      setLine(link ? { left: link.offsetLeft, width: link.offsetWidth } : null);
    };
    // A new observer reports the size after the next layout. Measuring here at once would force that layout
    // during the first render, which makes the longest task on the main thread.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [list, active]);

  // Only after the first paint, so the line does not slide in from the start on load
  useEffect(() => {
    const frame = requestAnimationFrame(() => setSlides(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return { line, slides };
}

export function TabLinks<Key extends string>({ label, links, active, currentPath, menuBelow }: TabLinksProps<Key>) {
  const listRef = useRef<HTMLUListElement>(null);
  const { line, slides } = useActiveLine(listRef, active);
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [shownActive, setShownActive] = useState(active);
  // Closes the menu when the active tab changes, also through Back, which the onClick of a link does not see
  if (active !== shownActive) {
    setShownActive(active);
    setMenuOpen(false);
  }

  const list = (
    <Box sx={{ position: 'relative' }}>
      <Box
        component="ul"
        ref={listRef}
        sx={(theme) => ({
          display: 'flex',
          gap: 1,
          margin: 0,
          padding: 0,
          listStyle: 'none',
          ...(menuBelow && {
            [theme.breakpoints.down(menuBelow)]: { flexDirection: 'column', gap: 0, paddingBlockEnd: 2 },
          }),
        })}
      >
        {links.map(({ key, label: linkLabel, to }) => (
          <li key={key}>
            <Box
              component={RouterLink}
              to={to}
              onClick={() => setMenuOpen(false)}
              aria-current={key === active ? currentOf(to, currentPath) : undefined}
              sx={(theme) => ({
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                minHeight: theme.spacing(7),
                paddingInline: 3,
                ...theme.typography.subtitle1,
                whiteSpace: 'nowrap',
                textDecoration: 'none',
                color: theme.palette.ome.textMuted,
                transition: transition(['color', 'background-color']),
                '&::after': {
                  content: '""',
                  position: 'absolute',
                  insetInline: 0,
                  insetBlockEnd: 0,
                  blockSize: ACTIVE_LINE,
                  backgroundColor: alpha(theme.palette.ome.brand, brandEdgeAlpha),
                  transform: 'scaleX(0)',
                  transformOrigin: 'left',
                  transition: transition(['transform'], motion.base),
                },
                '&:hover': { color: theme.palette.ome.text, textDecoration: 'none' },
                '&:hover:not([aria-current])::after': { transform: 'scaleX(1)' },
                // Inside the tab: the scrolling nav would clip a ring outside it
                '&:focus-visible': { ...focusRing, outlineOffset: -2 },
                '&[aria-current]': { color: theme.palette.ome.text },
                ...(menuBelow && {
                  [theme.breakpoints.down(menuBelow)]: {
                    borderInlineStart: `${ACTIVE_LINE}px solid transparent`,
                    '&::after': { display: 'none' },
                    '&:hover': { backgroundColor: theme.palette.ome.surfaceMuted },
                    '&[aria-current]': {
                      borderInlineStartColor: theme.palette.ome.brand,
                      backgroundColor: theme.palette.ome.brandTint,
                    },
                  },
                }),
              })}
            >
              {linkLabel}
            </Box>
          </li>
        ))}
      </Box>
      <Box
        aria-hidden
        sx={(theme) => ({
          position: 'absolute',
          insetBlockEnd: 0,
          insetInlineStart: 0,
          blockSize: ACTIVE_LINE,
          inlineSize: line?.width ?? 0,
          transform: `translateX(${line?.left ?? 0}px)`,
          opacity: line ? 1 : 0,
          backgroundColor: theme.palette.ome.brand,
          pointerEvents: 'none',
          transition: slides ? transition(['transform', 'inline-size', 'opacity'], motion.slow) : 'none',
          ...(menuBelow && { [theme.breakpoints.down(menuBelow)]: { display: 'none' } }),
        })}
      />
    </Box>
  );

  return (
    <Box
      component="nav"
      aria-label={label}
      sx={(theme) => ({
        overflowX: 'auto',
        ...(menuBelow && { [theme.breakpoints.down(menuBelow)]: { overflow: 'visible' } }),
      })}
    >
      {menuBelow ? (
        <>
          <Box sx={(theme) => ({ display: 'none', [theme.breakpoints.down(menuBelow)]: { display: 'block' } })}>
            <Button
              variant="ghost"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              startIcon={menuOpen ? <Close /> : <Menu />}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              Menu
            </Button>
          </Box>
          <Collapsible id={menuId} open={menuOpen} closesBelow={menuBelow}>
            {list}
          </Collapsible>
        </>
      ) : (
        list
      )}
    </Box>
  );
}
