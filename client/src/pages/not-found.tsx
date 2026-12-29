import { PageBreadcrumb } from "@/components/public/page-breadcrumb";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import { isReservedTenantSlug } from "@shared/tenant-paths";
import { NotFoundScene } from "@/revamp/trouble";
import { useUiConfig } from "@/revamp/use-ui-config";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";

export default function NotFound({ redirectTo = '/' }: { redirectTo?: string | null }) {
  const { isNew } = useUiConfig();
  if (isNew && /(^|\/)dashboard\//.test(window.location.pathname)) return <DashboardNotFound />;
  // Tampilan baru tidak memindahkan pengunjung otomatis: alamat yang salah bisa dibaca dan diperbaiki.
  return isNew ? <NotFoundScene community={redirectTo === null && !isReservedTenantSlug(window.location.pathname.split('/')[1])} /> : <ClassicNotFound redirectTo={redirectTo} />;
}

/** Di dalam dashboard cukup isinya saja: header dan menunya sudah disediakan rangka dashboard. */
function DashboardNotFound() {
  return (
    <div data-enco-page="/dashboard/__lost" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold text-foreground">Halaman ini tidak ada</h1>
      <p className="mt-2 text-muted-foreground">Alamatnya mungkin berubah atau salah ketik. Pilih halaman lain dari menu.</p>
      <Link href="/dashboard" className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-primary px-5 font-semibold text-primary-foreground">
        Ke Dashboard
      </Link>
    </div>
  );
}

function ClassicNotFound({ redirectTo }: { redirectTo: string | null }) {
  const [, navigate] = useLocation();
  const [secondsLeft, setSecondsLeft] = useState(5);

  useEffect(() => {
    if (!redirectTo) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          navigate(redirectTo);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [navigate, redirectTo]);

  return (
    <div className="min-h-screen w-full flex flex-col items-center justify-center bg-background text-foreground dark:bg-slate-950 dark:text-slate-100 px-4">
      <PageBreadcrumb
        className="mb-6 self-stretch max-w-md mx-auto w-full"
        items={[{ label: "Beranda", href: "/" }, { label: "Halaman tidak ditemukan" }]}
      />
      <Card className="w-full max-w-md mx-auto bg-card text-card-foreground dark:bg-slate-900/90 dark:border-slate-700/80 shadow-lg">
        <CardContent className="pt-6 pb-5">
          <div className="flex mb-3 gap-2 items-center">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <div>
              <h1 className="text-2xl font-bold text-foreground dark:text-slate-50">
                404 Page Not Found
              </h1>
              <p className="text-xs text-muted-foreground dark:text-slate-400">
                Sepertinya kamu nyasar halaman.
              </p>
            </div>
          </div>

          {redirectTo ? (
            <>
              <p className="mt-3 text-sm text-muted-foreground dark:text-slate-300">
                Kamu akan diarahkan otomatis ke beranda dalam{" "}
                <span className="font-semibold text-primary">{secondsLeft}</span>{" "}
                detik.
              </p>

              <div className="mt-3 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-1000 ease-linear"
                  style={{ width: `${(secondsLeft / 5) * 100}%` }}
                />
              </div>

              <button
                type="button"
                onClick={() => navigate(redirectTo)}
                className="mt-5 inline-flex items-center justify-center rounded-md bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-sm hover:opacity-90 transition-colors w-full"
              >
                Ke beranda sekarang
              </button>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground dark:text-slate-300">
              Komunitas atau halaman ini tidak ditemukan. Periksa URL, atau buka situs HIMATIF dari beranda resmi.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
