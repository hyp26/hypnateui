import React, { useEffect, useMemo, useState } from 'react';
import RecordEditor from '../components/RecordEditor';
import { Plus } from 'lucide-react';
import { adminAnnouncementsApi, getApiErrorMessage } from '../lib/adminApi';
import type { Announcement } from '../types';
import AnnouncementStats from '../components/Announcements/AnnouncementStats';
import AnnouncementFilters from '../components/Announcements/AnnouncementFilters';
import AnnouncementList from '../components/Announcements/AnnouncementList';
import '../styles/Announcements.css';

const typeOptions = ['All', 'Feature', 'Maintenance', 'General', 'Security'];
const statusOptions = ['All', 'Published', 'Draft', 'Archived', 'Expired'];

export const Announcements: React.FC = () => {
  const [editor,setEditor]=useState<Announcement|null|undefined>(undefined);
  const [refresh,setRefresh]=useState(0);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  useEffect(() => {
    let cancelled = false;setIsLoading(true);setLoadError(null);

    adminAnnouncementsApi
      .list({ limit: 100 })
      .then((response) => {
        if (cancelled) return;
        setAnnouncements(response.data);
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
  }, [refresh]);

  const filteredAnnouncements = useMemo(() => {
    const now = new Date();
    const query = searchQuery.trim().toLowerCase();

    return announcements.filter((announcement) => {
      const matchesSearch =
        !query ||
        announcement.title.toLowerCase().includes(query) ||
        announcement.content.toLowerCase().includes(query);

      const matchesType =
        typeFilter === 'All' ||
        announcement.type === typeFilter.toUpperCase();

      const isExpired =
        announcement.status === 'PUBLISHED' &&
        !!(announcement.expiresAt || announcement.endsAt) &&
        new Date((announcement.expiresAt || announcement.endsAt) as string) <= now;

      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Published' &&
          announcement.status === 'PUBLISHED' &&
          !isExpired) ||
        (statusFilter === 'Draft' && announcement.status === 'DRAFT') ||
        (statusFilter === 'Archived' && announcement.status === 'ARCHIVED') || (statusFilter === 'Expired' && isExpired);

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [announcements, searchQuery, typeFilter, statusFilter]);

  const clearFilters = () => {
    setSearchQuery('');
    setTypeFilter('All');
    setStatusFilter('All');
  };

  return (
    <div className="announcements-page">
      <header className="announcements-page__header">
        <div>
          <h1 className="announcements-page__title">Announcements</h1>
          <p className="announcements-page__subtitle">
            Manage platform-wide announcements
          </p>
        </div>

        <button type="button" onClick={()=>setEditor(null)} className="announcements-primary-button">
          <Plus size={17} />
          Create Announcement
        </button>
      </header>

      <AnnouncementStats announcements={announcements} />

      {loadError && (
        <div className="announcements-card announcements-card--filters">
          <span role="alert">{loadError}</span>
        </div>
      )}

      <section className="announcements-card announcements-card--filters">
        <AnnouncementFilters
          searchQuery={searchQuery}
          typeFilter={typeFilter}
          statusFilter={statusFilter}
          typeOptions={typeOptions}
          statusOptions={statusOptions}
          onSearchChange={setSearchQuery}
          onTypeChange={setTypeFilter}
          onStatusChange={setStatusFilter}
          onClear={clearFilters}
        />
      </section>

      <AnnouncementList
        announcements={announcements}
        filteredAnnouncements={filteredAnnouncements}
        isLoading={isLoading} onCreate={()=>setEditor(null)} onEdit={setEditor}
      />
      {editor!==undefined&&<RecordEditor key={editor?.id??"new"} title={editor?"Edit announcement":"Create announcement"} fields={[{name:"title",label:"Title",value:editor?.title,required:true},{name:"content",label:"Content",value:editor?.content,type:"textarea",required:true},{name:"type",label:"Type",type:"select",value:editor?.type??"GENERAL",options:["GENERAL","MAINTENANCE","FEATURE","SECURITY"]},{name:"status",label:"Status",type:"select",value:editor?.status??"DRAFT",options:["DRAFT","PUBLISHED","ARCHIVED"]},{name:"priority",label:"Priority",type:"select",value:editor?.priority??"MEDIUM",options:["LOW","MEDIUM","HIGH","CRITICAL"]},{name:"targetAudience",label:"Audience",type:"select",value:editor?.targetAudience??"ALL",options:["ALL","SELLERS","CUSTOMERS"]}]} onClose={()=>setEditor(undefined)} onSave={async v=>{const payload={...v,startsAt:editor?.startsAt??undefined,endsAt:editor?.endsAt??undefined};if(editor)await adminAnnouncementsApi.update(editor.id,payload);else await adminAnnouncementsApi.create(payload);setRefresh(x=>x+1);}} onDelete={editor?async()=>{await adminAnnouncementsApi.remove(editor.id);setRefresh(x=>x+1);}:undefined}/>}
    </div>
  );
};

export default Announcements;
