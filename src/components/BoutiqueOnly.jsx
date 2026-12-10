import { Navigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useShopServices } from '../hooks/useBoutique';

/**
 * A screen only a boutique's shop has (the diary, due and ready). In a retail shop its address is like any address CRM
 * does not have: To do today, with no word about Boutique (the owner, 10 Dec: "no screens or functionalities of
 * boutique need to show here").
 */
export default function BoutiqueOnly({ children }) {
  const services = useShopServices();
  if (services.isLoading) return <main className="crm-page"><div className="crm-card crm-row crm-muted"><Loader2 size={16} className="animate-spin" /> Loading…</div></main>;
  return services.data?.using ? children : <Navigate to="/today" replace />;
}
