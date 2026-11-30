import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { documentController } from '@/controllers/document/DocumentController';
import { locationHref } from '@/views/app/links';
import { LoadError, Loading } from '@/views/components/feedback';
import { AppError } from '@/managers/AppError';

/** Opens any document by id on the page that shows it (a picking on its request, a put away on its source…). */
export function DocumentRedirectPage() {
  const { id } = useParams();
  const [to, setTo] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  useEffect(() => { documentController.locate(id).then(at => setTo(locationHref(at))).catch(e => setError(AppError.of(e))); }, [id]);
  if (error) return <LoadError error={error} />;
  return to ? <Navigate to={to} replace /> : <Loading />;
}
