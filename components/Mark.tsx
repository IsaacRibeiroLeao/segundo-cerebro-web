import Image from "next/image";
import symbol from "@/public/logo.png";

export function Mark() {
  return (
    <Image
      src={symbol}
      className="sb-mark"
      alt=""
      width={36}
      height={36}
      loading="eager"
      unoptimized
    />
  );
}
