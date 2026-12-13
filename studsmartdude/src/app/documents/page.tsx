"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, formatDate } from "@/lib/client";
import { FileText, Trash2, Loader2, FolderOpen } from "lucide-react";

export default function DocumentsPage() {
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const load = async () => { try { const d = await api<any>("/api/documents"); setDocs(d.documents||[]);} finally { setLoading(false);} };
  useEffect(()=>{ load(); }, []);
  const del = async (id: string) => { if(!confirm("Delete this document and all generated content?")) return; await api(`/api/documents/${id}`, {method:"DELETE"}); setDocs(d=>d.filter(x=>x.id!==id)); };

  return (
    <div className="space-y-5">
      <div className="glass rounded-3xl p-6">
        <h1 className="text-2xl md:text-3xl font-extrabold flex items-center gap-2"><FolderOpen className="w-7 h-7 text-purple-300"/> My Documents</h1>
        <p className="text-slate-400 mt-1">All your uploaded study materials in one place.</p>
      </div>
      <div className="glass rounded-3xl p-6">
        {loading ? <div className="text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin"/> Loading...</div> :
         docs.length === 0 ? <div className="text-slate-400">No documents yet. <Link href="/" className="text-purple-300 underline">Upload one from Dashboard</Link>.</div> :
         <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
           {docs.map(doc => (
             <div key={doc.id} className="rounded-2xl bg-white/[0.03] border border-white/10 p-4">
               <div className="flex items-start justify-between gap-2">
                 <div className="min-w-0">
                   <div className="flex gap-2 mb-1"><span className="badge badge-purple uppercase">{doc.fileType}</span><span className="badge badge-blue">{doc.status}</span></div>
                   <h3 className="font-semibold truncate">{doc.name}</h3>
                   <p className="text-xs text-slate-400 mt-1">{doc.subject} • {formatDate(doc.uploadedAt)} • {doc.wordCount||0} words</p>
                 </div>
                 <button onClick={()=>del(doc.id)} className="p-2 text-slate-500 hover:text-red-300"><Trash2 className="w-4 h-4"/></button>
               </div>
               <div className="mt-4 flex gap-2">
                 <Link href={`/document/${doc.id}`} className="btn-primary !py-2 !px-3 text-sm flex-1 text-center">Open Workspace</Link>
               </div>
             </div>
           ))}
         </div>}
      </div>
    </div>
  );
}
