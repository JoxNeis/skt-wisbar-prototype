import { Button, IconButton, type ButtonProps } from 'enterract';
import { Icon, type IconName } from './Icon';
import { cx } from '@/utils/format';

export interface BtnProps extends Omit<ButtonProps, 'icon' | 'size'> {
  icon?: IconName;
  size?: 'sm' | 'md' | 'lg';
}

/**
 * enterract Button with a WISBAR icon; `lg` is the 56 px touch size used on the warehouse floor.
 * Without text it becomes an enterract IconButton: `title` is then its accessible name and tooltip.
 */
export function Btn({ icon, size = 'md', variant = 'secondary', className, children, title, ...rest }: BtnProps) {
  const iconSize = size === 'sm' ? 16 : 18;
  const iconOnly = children === undefined || children === null || children === false;
  if (iconOnly && icon) {
    return <IconButton icon={<Icon name={icon} size={iconSize} />} aria-label={title ?? ''} variant={variant} size={size === 'sm' ? 'sm' : 'md'} className={className} {...rest} />;
  }
  return (
    <Button variant={variant} size={size === 'sm' ? 'sm' : 'md'} title={title} className={cx(size === 'lg' && 'wb-lg', className)}
      icon={icon ? <Icon name={icon} size={iconSize} /> : undefined} {...rest}>
      {children}
    </Button>
  );
}
