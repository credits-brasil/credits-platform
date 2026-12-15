import { useEffect, useState } from "react";
import { useLocation } from "wouter";

import { PRODUCTS, findProductByPath } from "@/constants/products";
import { useAllowedProducts } from "@/hooks/useAllowedProducts";
import { StickyIdentificationProvider } from "@/hooks/useStickyIdentification";

import Sidebar from "./Sidebar";
import Header from "./Header";

const HEADER_HEIGHT = 68;
const SEARCH_PATHS = [
  "325-spc-maxi",
  "629-spc-positivo-intermediario-pj",
  "695-spc-mais",
  "668-spc-avancada-pj",
  "323-novo-spc-mix-mais",
  "337-spc-relatorio-pj",
  "678-spc-positivo-intermediaria-pj",
].map((product) => `/credito-risco/${product}`);

interface LayoutProps {
  children: React.ReactNode;
  onLogout: () => void;
}

function LayoutContent({ children, onLogout }: LayoutProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [location, setLocation] = useLocation();
  const allowedProducts = useAllowedProducts();
  const currentProduct = findProductByPath(location);
  // Produto não liberado para a empresa selecionada: não renderiza a página
  // (a de resultado faria a consulta) e leva para o primeiro produto liberado.
  const isProductBlocked =
    !!currentProduct && !allowedProducts.some((product) => product.code === currentProduct.code);

  useEffect(() => {
    if (isProductBlocked) {
      setLocation(allowedProducts[0]?.path ?? "/home", { replace: true });
    }
  }, [isProductBlocked, allowedProducts, setLocation]);

  const isSearchPage = SEARCH_PATHS.includes(location);
  const isResultPage = SEARCH_PATHS.some(
    (path) => location === `${path}/resultado`,
  );

  console.log("isResultPage", isResultPage);

  useEffect(() => {
    if (isResultPage) {
      setCollapsed(true);
    }
  }, [isResultPage]);

  console.log(collapsed);

  useEffect(() => {
    if (!isSearchPage) {
      document.body.style.overflow = "";
      document.documentElement.style.overflow = "";
      return;
    }

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [isSearchPage]);

  return (
    <div className="h-screen bg-background" data-print-layout-root>
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        headerHeight={HEADER_HEIGHT}
      />
      <Header sidebarCollapsed={collapsed} onLogout={onLogout} />
      <main
        data-print-content
        className={`${isSearchPage
            ? "overflow-hidden px-25 py-6 lg:px-10"
            : "px-25 py-6 lg:px-10"
          } ${collapsed
            ? "[--layout-sidebar-width:64px]"
            : "[--layout-sidebar-width:350px]"
          }`}
        style={
          isSearchPage
            ? {
              marginLeft: collapsed ? "64px" : "350px",
              marginTop: `${HEADER_HEIGHT}px`,
              transition: "margin-left 0.3s ease",
              height: `calc(100vh - ${HEADER_HEIGHT}px)`,
              minHeight: `calc(100vh - ${HEADER_HEIGHT}px)`,
              overflow: "hidden",
            }
            : {
              marginLeft: collapsed ? "64px" : "350px",
              marginTop: `${HEADER_HEIGHT}px`,
              transition: "margin-left 0.3s ease",
            }
        }
      >
        <div
          data-print-container
          className={
            isSearchPage
              ? "mx-auto h-full w-full px-7.5 overflow-hidden"
              : "mx-auto w-full px-7.5"
          }
        >
          {isProductBlocked ? null : children}
        </div>
      </main>
    </div>
  );
}

export default function Layout(props: LayoutProps) {
  return (
    <StickyIdentificationProvider>
      <LayoutContent {...props} />
    </StickyIdentificationProvider>
  );
}
