import { Link, type LinkProps } from 'react-router';
import { cx } from '@/utils/format';

/** A router link styled as an enterract Link (the docs: wrap your router's Link with the erp-link class). */
export function AppLink({ className, code, ...props }: LinkProps & { code?: boolean }) {
  return <Link className={cx('erp-link', code && 'code', className)} {...props} />;
}
