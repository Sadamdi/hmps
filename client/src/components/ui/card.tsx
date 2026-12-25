import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Jarak bawaan kartu. Sisi yang sudah diatur pemakai lewat className dilewati, karena varian `sm:` bawaan
 * akan mengalahkan kelas tanpa awalan (mis. `p-4`) di layar lebar.
 */
function cardPadding(className: string | undefined, top: string) {
  const has = (side: string) => new RegExp(`(^|\\s)${side}-`).test(className ?? "")
  if (has("p")) return ""
  return cn(
    !has("px") && "px-5 sm:px-6",
    !has("py") && !has("pb") && "pb-5 sm:pb-6",
    !has("py") && !has("pt") && top
  )
}

const Card = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    // Animasi masuk bawaan (lib/reveal.ts); bisa dimatikan dengan data-aos="" atau diganti varian lain.
    data-aos="fade-up"
    className={cn(
      "rounded-2xl border border-border/70 bg-card text-card-foreground shadow-[0_1px_2px_hsl(222_47%_11%/0.04),0_12px_36px_hsl(222_47%_11%/0.04)]",
      className
    )}
    {...props}
  />
))
Card.displayName = "Card"

const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1.5", cardPadding(className, "pt-5 sm:pt-6"), className)}
    {...props}
  />
))
CardHeader.displayName = "CardHeader"

const CardTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      "text-2xl font-semibold leading-none tracking-tight",
      className
    )}
    {...props}
  />
))
CardTitle.displayName = "CardTitle"

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
CardDescription.displayName = "CardDescription"

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn(cardPadding(className, "pt-0"), className)} {...props} />
))
CardContent.displayName = "CardContent"

const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center", cardPadding(className, "pt-0"), className)}
    {...props}
  />
))
CardFooter.displayName = "CardFooter"

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent }
