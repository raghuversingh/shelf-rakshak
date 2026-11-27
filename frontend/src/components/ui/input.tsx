import { forwardRef, InputHTMLAttributes } from "react"; import { cn } from "../../lib/utils";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => <input ref={ref} className={cn("min-h-[44px] w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-forest-600", className)} {...p} />);
export const Label = (p: React.LabelHTMLAttributes<HTMLLabelElement>) => <label className="mb-1 block text-sm font-medium text-stone-700" {...p} />;
