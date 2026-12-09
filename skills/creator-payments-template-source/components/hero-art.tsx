/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";
import athens960 from "@/public/art/athens-960.webp";
import athens1536 from "@/public/art/athens-1536.webp";

export function HeroArt({ className, position = "50% 55%" }: { className?: string; position?: string }) {
  return (
    <div className={cn("scallop-bottom overflow-hidden rounded-t-[22px]", className)}>
      <img
        src={athens1536.src}
        srcSet={`${athens960.src} 960w, ${athens1536.src} 1536w`}
        sizes="(max-width: 768px) 100vw, 1152px"
        alt="A painted ancient Athenian stoa with a scribe receiving a sealed letter"
        className="h-full w-full object-cover"
        style={{ objectPosition: position }}
      />
    </div>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("text-[12px] font-medium uppercase tracking-[0.16em] text-[#4c5f63]", className)}>{children}</p>;
}
