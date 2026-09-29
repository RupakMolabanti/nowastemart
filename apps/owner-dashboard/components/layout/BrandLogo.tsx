import Image from "next/image";
import { OWNER_APP_NAME, OWNER_LOGO_PATH } from "../../lib/brand";

type BrandLogoProps = {
  className?: string;
  priority?: boolean;
};

export function BrandLogo({ className = "brand-logo-full", priority = false }: BrandLogoProps) {
  return (
    <Image
      src={OWNER_LOGO_PATH}
      alt={OWNER_APP_NAME}
      width={240}
      height={240}
      className={className}
      priority={priority}
    />
  );
}
