import { parseBuyNow } from '../../../../application/checkout';
import { CheckoutView } from '../../../../presentation/checkout/CheckoutView';

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CheckoutView buyNow={parseBuyNow(await searchParams)} />;
}
