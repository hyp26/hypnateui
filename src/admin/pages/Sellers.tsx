import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import SellerManageModal from '../components/Sellers/SellerManageModal';
import { useAdminStore } from '../stores/useAdminStore';
import { adminSellersApi, getApiErrorMessage } from '../lib/adminApi';
import type { Seller } from '../types';
import SellersStats from '../components/Sellers/SellersStats';
import SellersFilters from '../components/Sellers/SellersFilters';
import SellersTable from '../components/Sellers/SellersTable';
import FreeAccessModal from '../components/Sellers/FreeAccessModal';
import '../styles/Sellers.css';

const statusOptions = ['All', 'Active', 'Inactive', 'Suspended', 'Trialing'];
const planOptions = ['All', 'Free', 'Starter', 'Pro', 'Business'];
const sortOptions = [
  { label: 'Newest', value: 'newest' },
  { label: 'Oldest', value: 'oldest' },
  { label: 'Revenue (High to Low)', value: 'revenue_desc' },
  { label: 'Revenue (Low to High)', value: 'revenue_asc' },
  { label: 'Products (High to Low)', value: 'products_desc' },
];

const formatRevenue = (amount: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);

export const Sellers: React.FC = () => {
  const adminUser = useAdminStore((state) => state.adminUser);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [params]=useSearchParams();
  const [searchQuery, setSearchQuery] = useState(params.get('q')??'');
  const [statusFilter, setStatusFilter] = useState('All');
  const [planFilter, setPlanFilter] = useState('All');
  const [sortBy, setSortBy] = useState('newest');
  const [selectedSellers, setSelectedSellers] = useState<Array<string | number>>([]);
  const [manageSeller,setManageSeller]=useState<Seller|null>(null);
  const [page,setPage]=useState(1);
  const [pages,setPages]=useState(1);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{setSearchQuery(params.get('q')??'');setPage(1);},[params]);
  const [freeAccessSeller, setFreeAccessSeller] = useState<Seller | null>(null);

  // Free-access management is a SUPER_ADMIN-only capability.
  // This is a UI convenience only: the backend independently
  // rejects grant/change/revoke requests from ADMIN and SUPPORT
  // users with HTTP 403.
  const canManageFreeAccess = adminUser?.role === 'SUPER_ADMIN';

  const loadSellers=()=>setRefresh(v=>v+1);
  useEffect(()=>{
    let cancelled=false;
    setIsLoading(true);setLoadError(null);setSelectedSellers([]);
    const timer=window.setTimeout(()=>{
      adminSellersApi.list({page,limit:25,search:searchQuery.trim()||undefined,status:statusFilter==='All'?undefined:statusFilter.toUpperCase(),sort:sortBy==='oldest'?'createdAt_asc':'createdAt_desc'})
      .then(response=>{if(cancelled)return;setSellers(response.data as unknown as Seller[]);setTotalCount(response.total);setPages(response.totalPages);if(page>response.totalPages)setPage(response.totalPages);})
      .catch(e=>{if(!cancelled){setLoadError(getApiErrorMessage(e));setSellers([]);}})
      .finally(()=>{if(!cancelled)setIsLoading(false);});
    },250);
    return()=>{cancelled=true;window.clearTimeout(timer);};
  },[page,searchQuery,statusFilter,sortBy,refresh]);

  const filteredSellers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = sellers.filter((seller) => {
      const matchesSearch =
        !query ||
        seller.businessName.toLowerCase().includes(query) ||
        seller.email.toLowerCase().includes(query) ||
        (seller.phone ?? '').toLowerCase().includes(query) || String(seller.id)===query;

      const matchesStatus =
        statusFilter === 'All' ||
        seller.status.toLowerCase() === statusFilter.toLowerCase();

      const matchesPlan =
        planFilter === 'All' ||
        seller.plan.toLowerCase() === planFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesPlan;
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'revenue_desc':
          return b.totalRevenue - a.totalRevenue;
        case 'revenue_asc':
          return a.totalRevenue - b.totalRevenue;
        case 'products_desc':
          return b.totalProducts - a.totalProducts;
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });
  }, [sellers, searchQuery, statusFilter, planFilter, sortBy]);

  const selectedVisibleCount = filteredSellers.filter((seller) =>
    selectedSellers.includes(seller.id)
  ).length;

  const toggleSellerSelection = (id: string | number) => {
    setSelectedSellers((previous) =>
      previous.includes(id)
        ? previous.filter((sellerId) => sellerId !== id)
        : [...previous, id]
    );
  };

  const selectAllVisible = () => {
    const visibleIds = filteredSellers.map((seller) => seller.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSellers.includes(id));

    setSelectedSellers((previous) =>
      allSelected
        ? previous.filter((id) => !visibleIds.includes(id))
        : Array.from(new Set([...previous, ...visibleIds]))
    );
  };

  const clearFilters = () => {
    setPage(1);
    setSearchQuery('');
    setStatusFilter('All');
    setPlanFilter('All');
    setSortBy('newest');
  };

  const totalRevenue = sellers.reduce((sum, seller) => sum + seller.totalRevenue, 0);
  const activeCount = sellers.filter((seller) => seller.status === 'ACTIVE').length;
  const trialingCount = sellers.filter((seller) => seller.status === 'TRIALING').length;

  return (
    <div className="sellers-page">
      <header className="sellers-page__header">
        <div>
          <h1 className="sellers-page__title">Sellers</h1>
          <p className="sellers-page__subtitle">Manage seller accounts · summary and plan/sort filters reflect the current page</p>
        </div>
      </header>

      <SellersStats
        total={sellers.length}
        active={activeCount}
        trialing={trialingCount}
        revenue={formatRevenue(totalRevenue)}
      />

      {loadError && (
        <div className="sellers-page__error" role="alert">
          {loadError}
        </div>
      )}

      <SellersFilters
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        planFilter={planFilter}
        sortBy={sortBy}
        statusOptions={statusOptions}
        planOptions={planOptions}
        sortOptions={sortOptions}
        onSearchChange={v=>{setSearchQuery(v);setPage(1);}}
        onStatusChange={v=>{setStatusFilter(v);setPage(1);}}
        onPlanChange={setPlanFilter}
        onSortChange={v=>{setSortBy(v);setPage(1);}}
        onClear={clearFilters}
      />

      <SellersTable
        sellers={filteredSellers}
        allSellersCount={totalCount || sellers.length}
        isLoading={isLoading}
        selectedSellers={selectedSellers}
        selectedVisibleCount={selectedVisibleCount}
        onToggle={toggleSellerSelection}
        onSelectAll={selectAllVisible}
        formatRevenue={formatRevenue}
        canManageFreeAccess={canManageFreeAccess}
        onManageFreeAccess={setFreeAccessSeller}
        onManage={setManageSeller}
      />

      <div className="sellers-page__footer">
        <span>
          Page {page} of {pages} · {filteredSellers.length} matching rows on this page · {totalCount} server results
        </span>
        <div className="sellers-page__pagination">
          <button type="button" className="sellers-secondary-button" disabled={page<=1||isLoading} onClick={()=>setPage(v=>v-1)}>Previous</button>
          <button type="button" className="sellers-secondary-button" disabled={page>=pages||isLoading} onClick={()=>setPage(v=>v+1)}>Next</button>
        </div>
      </div>

      <span className="sellers-page__admin-user" aria-hidden="true">
        {adminUser?.role ?? ''}
      </span>

      {manageSeller&&<SellerManageModal seller={manageSeller} role={adminUser?.role??""} onClose={()=>setManageSeller(null)} onSuccess={loadSellers}/>}
      {canManageFreeAccess && freeAccessSeller && (
        <FreeAccessModal
          seller={freeAccessSeller}
          onClose={() => setFreeAccessSeller(null)}
          onSuccess={() => {
            setFreeAccessSeller(null);
            // Refresh the seller list so the effective access
            // state (accessSource / adminGrant) is up to date.
            loadSellers();
          }}
        />
      )}
    </div>
  );
};

export default Sellers;
