import React, { useEffect, useMemo, useState } from 'react';
import RecordEditor from '../components/RecordEditor';
import {useAdminStore} from '../stores/useAdminStore';
import { Plus } from 'lucide-react';
import { adminTicketsApi, getApiErrorMessage, type AdminTicket } from '../lib/adminApi';
import type { Ticket } from '../types';
import TicketStats from '../components/Tickets/TicketStats';
import TicketFilters from '../components/Tickets/TicketFilters';
import TicketTable from '../components/Tickets/TicketTable';
import '../styles/Tickets.css';

const mapApiTicket = (ticket: AdminTicket): Ticket => ({
  id: ticket.ticketNumber || ticket.id,
  ticketNumber: ticket.ticketNumber || ticket.id,
  subject: ticket.subject,
  description: ticket.description,
  status: ticket.status as Ticket['status'],
  priority: ticket.priority as Ticket['priority'],
  category: ticket.category,
  sellerId: ticket.sellerId,
  customerId: ticket.customerId,
  assignedToId: ticket.assignedToId,
  assignedTo: ticket.assignedTo ? ticket.assignedTo.id : undefined,
  tags: ticket.tags,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
});

const statusOptions = ['All', 'Open', 'Pending', 'In Progress', 'Resolved', 'Closed'];
const priorityOptions = ['All', 'Critical', 'High', 'Medium', 'Low'];

export const Tickets: React.FC = () => {
  const adminRole=useAdminStore(s=>s.adminUser?.role);
  const [editor,setEditor]=useState<Ticket|null|undefined>(undefined);
  const [refresh,setRefresh]=useState(0);
  const [page,setPage]=useState(1),[pages,setPages]=useState(1);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [selectedTickets, setSelectedTickets] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);setLoadError(null);

    adminTicketsApi
      .list({ limit: 25,page,search:searchQuery.trim()||undefined,status:statusFilter==="All"?undefined:statusFilter.toUpperCase().replace(" ","_"),priority:priorityFilter==="All"?undefined:priorityFilter.toUpperCase() })
      .then((response) => {
        if (cancelled) return;
        setTickets(response.data.map(mapApiTicket));setPages(response.totalPages);if(page>response.totalPages)setPage(response.totalPages);
        setIsLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(getApiErrorMessage(error));
        setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refresh,page,searchQuery,statusFilter,priorityFilter]);

  const filteredTickets = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return tickets.filter((ticket) => {
      const matchesSearch =
        !query ||
        ticket.id.toLowerCase().includes(query) ||
        ticket.subject.toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'All' ||
        ticket.status.toLowerCase() === statusFilter.toLowerCase().replace(' ', '_');

      const matchesPriority =
        priorityFilter === 'All' ||
        ticket.priority.toLowerCase() === priorityFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesPriority;
    });
  }, [tickets, searchQuery, statusFilter, priorityFilter]);

  useEffect(() => {
    setSelectedTickets((current) =>
      current.filter((id) => filteredTickets.some((ticket) => ticket.id === id)),
    );
  }, [filteredTickets]);

  const clearFilters = () => {
    setPage(1);setSearchQuery('');
    setStatusFilter('All');
    setPriorityFilter('All');
  };

  const toggleTicketSelection = (id: string) => {
    setSelectedTickets((current) =>
      current.includes(id)
        ? current.filter((ticketId) => ticketId !== id)
        : [...current, id],
    );
  };

  const selectAll = () => {
    const visibleIds = filteredTickets.map((ticket) => ticket.id);
    const allVisibleSelected =
      visibleIds.length > 0 &&
      visibleIds.every((id) => selectedTickets.includes(id));

    setSelectedTickets((current) =>
      allVisibleSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : Array.from(new Set([...current, ...visibleIds])),
    );
  };

  return (
    <div className="tickets-page">
      <header className="tickets-page__header">
        <div>
          <h1 className="tickets-page__title">Support Tickets</h1>
          <p className="tickets-page__subtitle">
            Manage support tickets · summary reflects the current page
          </p>
        </div>

        <button type="button" className="tickets-primary-button" onClick={()=>setEditor(null)}>
          <Plus size={17} />
          Create Ticket
        </button>
      </header>

      <TicketStats tickets={tickets} />

      {loadError && (
        <div className="tickets-card tickets-card--filters">
          <span role="alert">{loadError}</span>
        </div>
      )}

      <section className="tickets-card tickets-card--filters">
        <TicketFilters
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          priorityFilter={priorityFilter}
          statusOptions={statusOptions}
          priorityOptions={priorityOptions}
          onSearchChange={v=>{setSearchQuery(v);setPage(1);}}
          onStatusChange={v=>{setStatusFilter(v);setPage(1);}}
          onPriorityChange={v=>{setPriorityFilter(v);setPage(1);}}
          onClear={clearFilters}
        />
      </section>

      <TicketTable
        tickets={tickets}
        filteredTickets={filteredTickets}
        isLoading={isLoading}
        selectedTickets={selectedTickets}
        onToggle={toggleTicketSelection}
        onSelectAll={selectAll} onManage={setEditor} page={page} pages={pages} onPage={setPage}
      />
      {editor!==undefined&&<RecordEditor key={editor?.id??"new"} title={editor?"Manage ticket "+editor.id:"Create ticket"} fields={[{name:"subject",label:"Subject",value:editor?.subject,required:true},{name:"description",label:"Description",value:editor?.description,type:"textarea"},{name:"priority",label:"Priority",value:editor?.priority??"MEDIUM",type:"select",options:["LOW","MEDIUM","HIGH","CRITICAL"]},...(editor?[{name:"status",label:"Status",value:editor.status,type:"select" as const,options:["OPEN","PENDING","IN_PROGRESS","RESOLVED","CLOSED"]}]:[{name:"sellerId",label:"Seller ID (optional)",type:"number" as const}])]} onClose={()=>setEditor(undefined)} onSave={async v=>{if(editor)await adminTicketsApi.update(editor.id,{subject:v.subject,description:v.description,priority:v.priority,status:v.status});else await adminTicketsApi.create({subject:v.subject,description:v.description,priority:v.priority,sellerId:v.sellerId?Number(v.sellerId):undefined});setRefresh(x=>x+1);}} onDelete={editor&&(adminRole==="SUPER_ADMIN"||adminRole==="ADMIN")?async()=>{await adminTicketsApi.remove(editor.id);setRefresh(x=>x+1);}:undefined}/>}
    </div>
  );
};

export default Tickets;
