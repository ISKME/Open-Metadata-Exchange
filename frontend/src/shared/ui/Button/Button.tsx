import Check from '@mui/icons-material/Check';
import MuiButton, { type ButtonProps as MuiButtonProps } from '@mui/material/Button';
import type { AnchorHTMLAttributes, ReactNode, Ref } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

type LinkProps =
  | ({ href: string } & Pick<AnchorHTMLAttributes<HTMLAnchorElement>, 'target' | 'rel'>)
  | { href?: undefined; target?: never; rel?: never };

export type ButtonProps = Omit<MuiButtonProps, 'variant' | 'color' | 'href' | 'ref'> &
  LinkProps & {
    variant?: ButtonVariant;
    done?: boolean;
    ref?: Ref<HTMLElement>;
  };

const muiVariant: Record<ButtonVariant, MuiButtonProps['variant']> = {
  primary: 'contained',
  secondary: 'outlined',
  ghost: 'text',
};

const doneIcon = <Check aria-hidden />;

export function Button({ variant = 'primary', done = false, startIcon, ref, ...props }: ButtonProps) {
  return (
    <MuiButton
      // MUI types the ref for a <button>, but with an href the element is an <a>
      ref={ref as Ref<HTMLButtonElement>}
      variant={muiVariant[done ? 'primary' : variant]}
      color="primary"
      startIcon={done ? doneIcon : startIcon}
      {...props}
    />
  );
}

export interface DoneLabelProps {
  children: ReactNode;
  ref?: Ref<HTMLElement>;
}

// The look of a done button for a state with nothing left to do. It is out of the Tab order, but a
// ref can still move the focus to it.
export function DoneLabel({ children, ref }: DoneLabelProps) {
  return (
    <MuiButton
      ref={ref as Ref<HTMLButtonElement>}
      component="span"
      role={undefined}
      tabIndex={-1}
      disableRipple
      variant="contained"
      color="primary"
      startIcon={doneIcon}
      sx={{ cursor: 'default', '&:hover': { backgroundColor: 'primary.main', boxShadow: 'none' } }}
    >
      {children}
    </MuiButton>
  );
}
