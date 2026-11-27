import { cn } from "../../lib/utils";
export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("rounded-2xl border border-stone-200 bg-white p-4 shadow-sm", className)} {...p} />;
