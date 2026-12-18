import Close from '@mui/icons-material/Close';
import Menu from '@mui/icons-material/Menu';
import Box from '@mui/material/Box';
import type { Breakpoint } from '@mui/material/styles';
import { type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { Button } from '../Button/Button';
import { Collapsible } from '../Collapsible/Collapsible';
import { activeLineSx, linkSx, listSx, menuButtonSx, navSx, type ActiveLine } from './tabLinksSx';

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

function currentOf(to: string, currentPath: string | undefined): 'page' | 'true' {
  return currentPath === undefined || currentPath === to ? 'page' : 'true';
}

function useActiveLine(list: RefObject<HTMLUListElement | null>, active: string | null) {
  const [line, setLine] = useState<ActiveLine | null>(null);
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
      <Box component="ul" ref={listRef} sx={listSx(menuBelow)}>
        {links.map(({ key, label: linkLabel, to }) => (
          <li key={key}>
            <Box
              component={RouterLink}
              to={to}
              onClick={() => setMenuOpen(false)}
              aria-current={key === active ? currentOf(to, currentPath) : undefined}
              sx={linkSx(menuBelow)}
            >
              {linkLabel}
            </Box>
          </li>
        ))}
      </Box>
      <Box aria-hidden sx={activeLineSx(line, slides, menuBelow)} />
    </Box>
  );

  return (
    <Box component="nav" aria-label={label} sx={navSx(menuBelow)}>
      {menuBelow ? (
        <>
          <Box sx={menuButtonSx(menuBelow)}>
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
