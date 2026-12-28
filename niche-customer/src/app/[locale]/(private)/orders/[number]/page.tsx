import { OrderDetailView } from '../../../../../presentation/orders/OrderDetailView';

type Props = { params: Promise<{ number: string }>; searchParams: Promise<{ placed?: string }> };

export default async function OrderPage({ params, searchParams }: Props) {
  const { number } = await params;
  const { placed } = await searchParams;
  return <OrderDetailView number={decodeURIComponent(number)} justPlaced={placed === '1'} />;
}
