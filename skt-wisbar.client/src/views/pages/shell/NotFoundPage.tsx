import { useNavigate } from 'react-router';
import { Card, EmptyState } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';

export function NotFoundPage() {
  const navigate = useNavigate();
  return (
    <Card>
      <EmptyState icon="search" title="Halaman tidak ditemukan">
        <p className="meta">Tautan ini mungkin dari versi prototipe yang lebih lama.</p>
        <Btn onClick={() => navigate('/')}>Ke dashboard</Btn>
      </EmptyState>
    </Card>
  );
}
