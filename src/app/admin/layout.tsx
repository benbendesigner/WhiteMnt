import Link from "next/link";
import { PlusIcon } from "lucide-react";
import AdminNav from "@/components/admin/AdminNav";
import { Button } from "@/components/ui/Button";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // The login page shares this layout, so only count inquiries for a signed-in admin.
  const session = await auth();
  const unreadInquiries = session?.user
    ? await prisma.contactInquiry.count({ where: { read: false } })
    : 0;

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link href="/admin" className="text-sm font-bold text-foreground">
              Admin
            </Link>
            <AdminNav unreadInquiries={unreadInquiries} />
          </div>
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            {session?.user && (
              <Button size="sm" render={<Link href="/admin/machines/new" />}>
                <PlusIcon className="mr-1 size-4" />
                New listing
              </Button>
            )}
            <Link href="/" className="transition-colors hover:text-primary">View site</Link>
            <form action="/api/auth/signout" method="POST">
              <button type="submit" className="transition-colors hover:text-destructive">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</div>
    </div>
  );
}
