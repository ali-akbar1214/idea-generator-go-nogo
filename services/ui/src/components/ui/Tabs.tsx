import * as RadixTabs from "@radix-ui/react-tabs";
import type { ReactNode } from "react";

export function Tabs({
  value,
  onValueChange,
  defaultValue,
  children,
  className = "",
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  defaultValue?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <RadixTabs.Root
      value={value}
      onValueChange={onValueChange}
      defaultValue={defaultValue}
      className={className}
    >
      {children}
    </RadixTabs.Root>
  );
}

export function TabsList({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <RadixTabs.List
      className={`flex items-center gap-6 border-b border-line ${className}`}
    >
      {children}
    </RadixTabs.List>
  );
}

export function TabsTrigger({
  value,
  children,
}: {
  value: string;
  children: ReactNode;
}) {
  return (
    <RadixTabs.Trigger
      value={value}
      className="relative -mb-px border-b-2 border-transparent pb-2.5 pt-1 text-13 font-medium text-ink-muted transition-dossier hover:text-ink data-[state=active]:border-accent data-[state=active]:text-ink"
    >
      {children}
    </RadixTabs.Trigger>
  );
}

export function TabsContent({
  value,
  children,
  className = "",
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <RadixTabs.Content value={value} className={`pt-5 ${className}`}>
      {children}
    </RadixTabs.Content>
  );
}
