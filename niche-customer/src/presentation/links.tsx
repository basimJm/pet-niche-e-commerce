import Link from 'next/link';
import { ButtonLink as UiButtonLink, type LinkComponent } from '@niche/ui';
import type { ComponentProps } from 'react';

/** Router link for every internal navigation, so the in-memory session survives client side transitions. */
export const AppLink: LinkComponent = Link as unknown as LinkComponent;

export function ButtonLink(props: ComponentProps<typeof UiButtonLink>) {
  return <UiButtonLink LinkComponent={AppLink} {...props} />;
}
