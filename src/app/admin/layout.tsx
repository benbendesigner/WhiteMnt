import AdminNav from "@/components/admin/AdminNav";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  // The login page shares this layout: no navigation until signed in.
  if (!session?.user) return <div className="min-h-screen bg-background text-foreground">{children}</div>;

  const unreadInquiries = await prisma.contactInquiry.count({ where: { read: false } });

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      <AdminNav unreadInquiries={unreadInquiries} userName={session.user.name} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}
