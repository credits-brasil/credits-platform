import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";

import { type MenuProduct, useAllowedProducts } from "@/hooks/useAllowedProducts";
import { trialDescription } from "@/hooks/useProductTrial";
import {
  Home,
  BookOpen,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronRight as ChevronRightSm,
  FileText,
  User,
  Building2,
  Star,
  BarChart2,
  ShieldCheck,
  Settings,
} from "lucide-react";

const SIDEBAR_BG = "#243871";
const SIDEBAR_BORDER = "#1a2a56";
const SIDEBAR_HOVER = "#2e4590";
const SIDEBAR_SUB_HOVER = "#243070";
const ACTIVE_ORANGE = "#ED884A";

interface SubItem {
  label: string;
  path: string;
  trial?: MenuProduct["trial"];
}

interface MenuItem {
  id: string;
  label: string;
  icon: React.ElementType;
  path?: string;
  subItems?: SubItem[];
}

interface MenuGroup {
  id: string;
  label?: string;
  labelIcon?: "star" | "apps";
  items: MenuItem[];
}

function buildMenuGroups(products: MenuProduct[]): MenuGroup[] {
  if (products.length === 0) return [];

  return [
    {
      id: "catalogo-grupo",
      items: [
        {
          id: "credito-risco",
          label: "Crédito e Risco",
          icon: BookOpen,
          subItems: products.map(({ label, path, trial }) => ({ label, path, trial })),
        },
      ],
    },
  ];
}

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  headerHeight?: number;
}

export default function Sidebar({
  collapsed,
  onToggle,
  headerHeight = 68,
}: SidebarProps) {
  const [location] = useLocation();
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>(
    {},
  );

  const [isAdminCompanyOperator, setIsAdminCompanyOperator] = useState(false);
  const allowedProducts = useAllowedProducts();
  const menuGroups = buildMenuGroups(allowedProducts);

  useEffect(() => {
    const readAdminAccess = () => {
      try {
        const selectedCompany = localStorage.getItem(
          "credits-platform-selected-company",
        );
        const storedUser = localStorage.getItem("credits-platform-auth-user");

        if (!selectedCompany || !storedUser) {
          setIsAdminCompanyOperator(false);
          return;
        }

        const selected = JSON.parse(selectedCompany) as { id?: string };
        const user = JSON.parse(storedUser) as {
          companies?: Array<{ id?: string; role?: "ADMIN" | "OPERATOR" }>;
        };
        const userCompany = user.companies?.find(
          (company) => company.id === selected.id,
        );
        setIsAdminCompanyOperator(userCompany?.role === "ADMIN");
      } catch {
        setIsAdminCompanyOperator(false);
      }
    };

    readAdminAccess();
    window.addEventListener("storage", readAdminAccess);
    window.addEventListener("credits-platform-company-change", readAdminAccess);
    return () => {
      window.removeEventListener("storage", readAdminAccess);
      window.removeEventListener(
        "credits-platform-company-change",
        readAdminAccess,
      );
    };
  }, []);

  const effectiveMenuGroups = isAdminCompanyOperator
    ? [
        ...menuGroups,
        {
          id: "configuracoes",
          label: "Configurações",
          labelIcon: "apps",
          items: [
            {
              id: "usuarios",
              label: "Usuários",
              icon: User,
              path: "/configuracoes/usuarios",
            },
          ],
        },
      ]
    : menuGroups;

  const allItems = effectiveMenuGroups.flatMap((g) => g.items);

  useEffect(() => {
    const parentWithActiveChild = allItems.find((item) =>
      item.subItems?.some((sub) => sub.path === location),
    );
    if (parentWithActiveChild) {
      setExpandedItems({ [parentWithActiveChild.id]: true });
    }
  }, [location]);

  const toggleExpand = (id: string) => {
    if (collapsed) return;
    setExpandedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleNavigation = (event: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (
      !event.defaultPrevented &&
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey &&
      location !== path &&
      !collapsed
    ) {
      onToggle();
    }
  };

  const isDirectlyActive = (item: MenuItem): boolean => {
    return !!item.path && location === item.path;
  };

  const hasActiveChild = (item: MenuItem): boolean => {
    return !!item.subItems?.some((sub) => sub.path === location);
  };

  const renderItem = (item: MenuItem) => {
    const Icon = item.icon;
    const hasSubItems = item.subItems && item.subItems.length > 0;
    const isExpanded = expandedItems[item.id];
    const active = isDirectlyActive(item);
    const childActive = hasActiveChild(item);

    return (
      <div key={item.id} className="mb-0.5">
        {item.path && !hasSubItems ? (
          <Link
            href={item.path}
            onClick={(event) => handleNavigation(event, item.path!)}
            title={collapsed ? item.label : undefined}
            className="w-full flex items-center rounded-md"
            style={{
              height: "40px",
              padding: collapsed ? "0 0 0 14px" : "0 10px",
              color: "rgba(255,255,255,0.85)",
              backgroundColor: active ? ACTIVE_ORANGE : "transparent",
              fontWeight: active ? 600 : 400,
              textDecoration: "none",
              transition: "background 0.15s, color 0.15s",
            }}
            onMouseEnter={(e) => {
              if (!active) {
                (e.currentTarget as HTMLAnchorElement).style.backgroundColor =
                  SIDEBAR_HOVER;
                (e.currentTarget as HTMLAnchorElement).style.color = "white";
              }
            }}
            onMouseLeave={(e) => {
              if (!active) {
                (e.currentTarget as HTMLAnchorElement).style.backgroundColor =
                  "transparent";
                (e.currentTarget as HTMLAnchorElement).style.color =
                  "rgba(255,255,255,0.85)";
              }
            }}
          >
            <Icon
              size={17}
              className="flex-shrink-0"
              style={{ minWidth: "17px" }}
            />
            {!collapsed && (
              <span className="ml-3 text-sm whitespace-nowrap flex-1 overflow-hidden text-ellipsis">
                {item.label}
              </span>
            )}
          </Link>
        ) : (
          <button
            onClick={() => (hasSubItems ? toggleExpand(item.id) : undefined)}
            title={collapsed ? item.label : undefined}
            className="w-full flex items-center text-left relative rounded-md"
            style={{
              height: "40px",
              padding: collapsed ? "0 0 0 14px" : "0 10px",
              color: "rgba(255,255,255,0.85)",
              backgroundColor: active ? ACTIVE_ORANGE : "transparent",
              fontWeight: active || childActive ? 600 : 400,
              transition: "background 0.15s, color 0.15s",
            }}
            onMouseEnter={(e) => {
              if (!active) {
                (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                  SIDEBAR_HOVER;
                (e.currentTarget as HTMLButtonElement).style.color = "white";
              }
            }}
            onMouseLeave={(e) => {
              if (!active) {
                (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                  "transparent";
                (e.currentTarget as HTMLButtonElement).style.color =
                  "rgba(255,255,255,0.85)";
              }
            }}
          >
            <Icon
              size={17}
              className="flex-shrink-0"
              style={{ minWidth: "17px" }}
            />
            {!collapsed && (
              <>
                <span className="ml-3 text-sm whitespace-nowrap flex-1 overflow-hidden text-ellipsis">
                  {item.label}
                </span>
                {hasSubItems && (
                  <span className="ml-auto flex-shrink-0">
                    {isExpanded ? (
                      <ChevronDown size={14} />
                    ) : (
                      <ChevronRightSm size={14} />
                    )}
                  </span>
                )}
              </>
            )}
          </button>
        )}

        {hasSubItems && !collapsed && isExpanded && (
          <div
            className="px-1 pb-1"
            style={{
              backgroundColor: SIDEBAR_BG,
              borderRadius: "0 0 6px 6px",
              marginTop: "1px",
            }}
          >
            {item.subItems!.map((sub) => {
              const subActive = location === sub.path;
              return (
                <Link
                  key={sub.path}
                  href={sub.path}
                  onClick={(event) => handleNavigation(event, sub.path)}
                  className="flex items-center rounded-md mx-1"
                  style={{
                    height: "36px",
                    padding: "4px 10px 4px 32px",
                    color: subActive ? "white" : "rgba(255,255,255,0.65)",
                    fontSize: "13px",
                    fontWeight: subActive ? 600 : 400,
                    textDecoration: "none",
                    backgroundColor: subActive ? ACTIVE_ORANGE : "transparent",
                    transition: "background 0.15s, color 0.15s",
                  }}
                  onMouseEnter={(e) => {
                    if (!subActive) {
                      (
                        e.currentTarget as HTMLAnchorElement
                      ).style.backgroundColor = SIDEBAR_SUB_HOVER;
                      (e.currentTarget as HTMLAnchorElement).style.color =
                        "rgba(255,255,255,0.95)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!subActive) {
                      (
                        e.currentTarget as HTMLAnchorElement
                      ).style.backgroundColor = "transparent";
                      (e.currentTarget as HTMLAnchorElement).style.color =
                        "rgba(255,255,255,0.65)";
                    }
                  }}
                >
                  <FileText
                    size={13}
                    className="flex-shrink-0 mr-2"
                    style={{ opacity: subActive ? 1 : 0.7 }}
                  />
                  <span className="whitespace-nowrap overflow-hidden text-ellipsis">
                    {sub.label}
                  </span>
                  {sub.trial && (
                    <span
                      // No item ativo o fundo já é laranja: o selo fica branco para não sumir.
                      className={`ml-auto flex-shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                        subActive ? "bg-white text-[#C2622A]" : "bg-amber-400/20 text-amber-300"
                      }`}
                      title={trialDescription(sub.trial)}
                    >
                      Degustação
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      data-print-hidden
      className="fixed top-0 left-0 z-40 flex flex-col"
      style={{
        width: collapsed ? "64px" : "350px",
        height: "100vh",
        backgroundColor: SIDEBAR_BG,
        transition: "width 0.3s ease",
        overflow: "hidden",
      }}
    >
      {/* Logo area + toggle */}
      <div
        className="flex items-center border-b overflow-hidden"
        style={{
          height: `${headerHeight}px`,
          borderColor: SIDEBAR_BORDER,
          padding: collapsed ? "0 12px" : "0 12px 0 20px",
          transition: "padding 0.3s ease",
          flexShrink: 0,
          justifyContent: collapsed ? "center" : "space-between",
        }}
      >
        {collapsed ? (
          <button
            onClick={onToggle}
            title="Expandir menu"
            style={{
              background: "none",
              border: "none",
              padding: 0,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
            }}
          >
            <img
              src="/credits-icon.png"
              alt="Credits"
              style={{
                height: "36px",
                width: "36px",
                objectFit: "cover",
                borderRadius: "8px",
              }}
            />
          </button>
        ) : (
          <>
            <img
              src="/credits-logo.png"
              alt="Credits"
              style={{
                height: "22px",
                width: "auto",
                filter: "brightness(0) invert(1)",
                objectFit: "contain",
              }}
            />
            <button
              onClick={onToggle}
              title="Recolher menu"
              className="flex items-center justify-center rounded-md flex-shrink-0"
              style={{
                width: "28px",
                height: "28px",
                color: "rgba(255,255,255,0.6)",
                transition: "background 0.15s, color 0.15s",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                  SIDEBAR_HOVER;
                (e.currentTarget as HTMLButtonElement).style.color = "white";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.backgroundColor =
                  "transparent";
                (e.currentTarget as HTMLButtonElement).style.color =
                  "rgba(255,255,255,0.6)";
              }}
            >
              <ChevronLeft size={16} />
            </button>
          </>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2">
        {effectiveMenuGroups.map((group, groupIndex) => (
          <div key={group.id}>
            {groupIndex > 0 && (
              <div
                className="mx-2"
                style={{
                  height: "1px",
                  backgroundColor: SIDEBAR_BORDER,
                  margin: "6px 8px",
                }}
              />
            )}
            {group.label && !collapsed && (
              <div
                className="flex items-center gap-1.5 px-2 mb-1"
                style={{ marginTop: groupIndex > 0 ? "4px" : 0 }}
              >
                {group.labelIcon === "apps" ? (
                  <span
                    className="material-symbols-outlined"
                    style={{
                      fontSize: "13px",
                      color: "rgba(255,255,255,0.35)",
                      flexShrink: 0,
                      lineHeight: 1,
                    }}
                  >
                    apps
                  </span>
                ) : (
                  <Star
                    size={10}
                    style={{ color: "rgba(255,255,255,0.35)", flexShrink: 0 }}
                  />
                )}
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 600,
                    letterSpacing: "0.08em",
                    color: "rgba(255,255,255,0.35)",
                    textTransform: "uppercase",
                    whiteSpace: "nowrap",
                  }}
                >
                  {group.label}
                </span>
              </div>
            )}
            {group.items.map(renderItem)}
          </div>
        ))}
      </nav>
    </aside>
  );
}
