import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import Icon from '../../../components/Icon';
import FrequentlyAccessedStar from '../../../components/FrequentlyAccessedStar';
import { TableLoader } from '../../../components/Loader';
import DateRangePicker from '../../../components/DateRangePicker';
import { useToast } from '../../../context/ToastContext';
import { useConfirmation } from '../../../context/ConfirmationContext';
import { getCompletedProjects, deleteProject, mapProjectToFrontend } from '../../../api/projectService';
import Pagination from '../../../components/Pagination';
import { formatDateOnly } from '../../../utils/dateFormatter';

const PAGE_SIZE = 20;

const CompletedProjects = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirmation();
  const user = useSelector((state) => state.auth.user);
  const canEdit = user?.role === 'admin' || !!user?.permissions?.projects?.edit;
  const canDelete = user?.role === 'admin' || !!user?.permissions?.projects?.delete;

  const [projects, setProjects] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [startDateFilter, setStartDateFilter] = useState('');
  const [endDateFilter, setEndDateFilter] = useState('');

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProjects, setTotalProjects] = useState(0);

  // Debounce search input to avoid spamming the backend API
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const fetchCompletedProjects = async () => {
    setIsLoading(true);
    try {
      const res = await getCompletedProjects({
        page: currentPage,
        limit: PAGE_SIZE,
        search: debouncedSearch,
        startDate: startDateFilter,
        endDate: endDateFilter,
      });
      if (res.success && res.projects) {
        setProjects(res.projects.map(mapProjectToFrontend));
        setTotalPages(res.pagination?.totalPages || 1);
        setTotalProjects(res.pagination?.totalProjects ?? res.pagination?.total ?? 0);
      } else {
        setProjects([]);
        setTotalPages(1);
        setTotalProjects(0);
      }
    } catch (err) {
      console.error('Error fetching completed projects:', err);
      toast.error('Failed to load completed projects');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCompletedProjects();
  }, [currentPage, debouncedSearch, startDateFilter, endDateFilter]);

  const handleDelete = (id, name) => {
    confirm({
      title: 'Delete Completed Project',
      message: `Are you sure you want to delete "${name}"? This action cannot be undone.`,
      confirmText: 'Delete',
      type: 'danger',
      onConfirm: async () => {
        try {
          const res = await deleteProject(id);
          if (res.success) {
            toast.success('Project deleted successfully');
            if (projects.length === 1 && currentPage > 1) {
              setCurrentPage((prev) => prev - 1);
            } else {
              fetchCompletedProjects();
            }
          } else {
            toast.error(res.message || 'Failed to delete project');
          }
        } catch (err) {
          console.error('Error deleting project:', err);
          toast.error('Failed to delete project');
        }
      },
    });
  };

  // Format currency in INR
  const formatCurrency = (val) => {
    if (val === "Not Applicable" || (typeof val === "string" && val.toLowerCase() === "not applicable")) {
      return "Not Applicable";
    }
    if (val === null || val === undefined || val === "" || isNaN(Number(val))) {
      return "—";
    }
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  // Helper to extract live project URL
  const getPrimaryLiveUrl = (project) => {
    if (!project || !project.urls || project.urls.length === 0) return null;
    const liveLink = project.urls.find(
      (u) =>
        (u.name && u.name.toLowerCase().includes('live')) ||
        (u.name && u.name.toLowerCase().includes('website')) ||
        (u.name && u.name.toLowerCase().includes('demo')) ||
        (u.name && u.name.toLowerCase().includes('url'))
    );
    return liveLink || project.urls[0];
  };

  // Helper to extract display hours
  const getDisplayHours = (project) => {
    const rawActual = project.actualHours || project.totalHours;
    if (rawActual && String(rawActual).trim()) {
      const val = String(rawActual).trim();
      return val.toLowerCase().includes('hr') ? val : `${val} hrs`;
    }
    if (project.totalActualHours && Number(project.totalActualHours) > 0) {
      return `${project.totalActualHours} hrs`;
    }
    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-headline-lg font-headline-lg text-on-surface">Completed Projects</h2>
            <FrequentlyAccessedStar
              name="Completed Projects"
              path="/admin/completed-projects"
              icon="task_alt"
              size={22}
            />
          </div>
          <p className="text-body-md text-on-surface-variant mt-1">
            Manage and view your completed projects, timelines, and budgets.
          </p>
        </div>
        {canEdit && (
          <button
            onClick={() => navigate('/admin/completed-projects/add')}
            className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer flex items-center gap-2"
          >
            <Icon name="add_circle" size={18} />
            Add Completed Project
          </button>
        )}
      </div>

   

      {/* Toolbar - Search & Date Filter */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4">
        {/* Search */}
        <div className="relative w-full md:w-[350px] lg:w-[420px] flex-shrink-0">
          <Icon
            name="search"
            size={20}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none"
          />
          <input
            type="text"
            placeholder="Search by project name, client, tech stack..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full h-11 bg-surface-container-low border border-outline-variant/30 rounded-lg pl-11 pr-10 text-sm text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setDebouncedSearch('');
                setCurrentPage(1);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </div>

        {/* Date Filter */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 self-start sm:self-auto w-full sm:w-auto">
          <div className="w-full sm:w-[250px] md:w-[270px]">
            <DateRangePicker
              startDateStr={startDateFilter}
              endDateStr={endDateFilter}
              align="right"
              onChange={(start, end) => {
                setStartDateFilter(start);
                setEndDateFilter(end);
                setCurrentPage(1);
              }}
            />
          </div>
          {(startDateFilter || endDateFilter) && (
            <button
              type="button"
              onClick={() => {
                setStartDateFilter('');
                setEndDateFilter('');
                setCurrentPage(1);
              }}
              className="h-10 sm:h-11 px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 rounded-lg border border-rose-200 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap flex-shrink-0"
              title="Clear Date Filter"
            >
              <Icon name="close" size={14} />
              Reset Date
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      {!isLoading && projects.length === 0 && !debouncedSearch && !startDateFilter && !endDateFilter ? (
        /* Empty State */
        <div className="bg-white rounded-2xl border border-outline-variant/30 p-12 text-center shadow-sm space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto border border-emerald-200/50 shadow-sm">
            <Icon name="assignment_turned_in" size={36} />
          </div>
          <div className="space-y-2 max-w-[520px] w-full mx-auto">
            <h3 className="text-xl font-bold text-on-surface">No Completed Projects Found</h3>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              {searchTerm || startDateFilter || endDateFilter
                ? 'No completed projects match your current search or date filter. Try resetting the filters.'
                : 'There are no completed projects recorded yet. You can add your first completed project directly!'}
            </p>
          </div>
          {canEdit && (
            <button
              onClick={() => navigate('/admin/completed-projects/add')}
              className="px-6 py-2.5 bg-primary text-white rounded-lg font-bold text-label-md shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer inline-flex items-center gap-2"
            >
              <Icon name="add_circle" size={18} />
              Add Completed Project
            </button>
          )}
        </div>
      ) : (
        /* TABLE VIEW */
        <div className="bg-white rounded-lg shadow-sm border border-outline-variant/30 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-surface-container/50 border-b border-outline-variant/20">
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider w-16">
                    Cover
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Project Name
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Client
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Type
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Budget
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Actual Time (Hours)
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Timeline
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                    Live URL
                  </th>
                  <th className="py-3 px-4 text-xs font-bold text-on-surface-variant uppercase tracking-wider text-center">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/20">
                {isLoading ? (
                  <TableLoader
                    colSpan={9}
                    message="Loading completed projects..."
                    subMessage="Fetching archived and completed project portfolio."
                    icon="task_alt"
                  />
                ) : projects.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-sm text-on-surface-variant font-medium">
                      No completed projects match your search or filter.
                    </td>
                  </tr>
                ) : (
                  projects.map((project) => {
                  const primaryUrl = getPrimaryLiveUrl(project);
                  const hoursDisplay = getDisplayHours(project);

                  return (
                    <tr key={project.id} className="hover:bg-surface-container-lowest/60 transition-colors">
                      {/* Image */}
                      <td className="py-3 px-4">
                        <div className="w-12 h-9 rounded-lg overflow-hidden bg-surface-container border border-outline-variant/20 flex-shrink-0">
                          <img
                            src={
                              project.image
                                ? project.image
                                : 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=100&auto=format&fit=crop&q=60'
                            }
                            alt=""
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              e.target.onerror = null;
                              e.target.src =
                                'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=100&auto=format&fit=crop&q=60';
                            }}
                          />
                        </div>
                      </td>

                      {/* Project Name */}
                      <td className="py-3 px-4">
                        <div
                          onClick={() => navigate(`/admin/projects/${project.id}?tab=submodules`)}
                          className="font-bold text-sm text-on-surface hover:text-primary transition-colors cursor-pointer max-w-[220px] truncate inline-flex items-center gap-1.5 group"
                          title={`Click to view Sub-Modules of ${project.name}`}
                        >
                          <span className="truncate">{project.name}</span>
                          <Icon
                            name="touch_app"
                            size={14}
                            className="text-primary/70 group-hover:text-primary group-hover:scale-110 transition-transform flex-shrink-0"
                          />
                        </div>
                        {project.technologies && project.technologies.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {project.technologies.slice(0, 2).map((t, idx) => (
                              <span key={idx} className="text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.2 rounded">
                                {t}
                              </span>
                            ))}
                            {project.technologies.length > 2 && (
                              <span className="text-[10px] text-on-surface-variant font-bold">
                                +{project.technologies.length - 2}
                              </span>
                            )}   
                          </div>
                        )}
                      </td>

                      {/* Client */}
                      <td className="py-3 px-4 text-xs font-semibold text-on-surface-variant">
                        {project.client || '—'}
                      </td>

                      {/* Type */}
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-surface-container text-on-surface">
                          {project.type || '—'}
                        </span>
                      </td>

                      {/* Budget */}
                      <td className="py-3 px-4 font-bold text-sm text-on-surface">
                        {formatCurrency(project.budget)}
                      </td>

                      {/* Time Taken */}
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200">
                          <Icon name="schedule" size={12} />
                          {hoursDisplay || '—'}
                        </span>
                      </td>

                      {/* Timeline */}
                      <td className="py-3 px-4 text-xs font-medium text-on-surface-variant whitespace-nowrap">
                        {project.startDate && project.endDate ? (
                          <>
                            {formatDateOnly(project.startDate)} - {formatDateOnly(project.endDate)}
                          </>
                        ) : project.endDate ? (
                          formatDateOnly(project.endDate)
                        ) : (
                          '—'
                        )}
                      </td>

                      {/* Live URL */}
                      <td className="py-3 px-4">
                        {primaryUrl && primaryUrl.url ? (
                          <a
                            href={primaryUrl.url.startsWith('http') ? primaryUrl.url : `https://${primaryUrl.url}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                            title={primaryUrl.url}
                          >
                            <span>Live Site</span>
                          </a>
                        ) : (
                          <span className="text-xs text-on-surface-variant/40 italic">No URL</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/projects/${project.id}`)}
                            className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
                            title="View Full Details"
                          >
                            <Icon name="visibility" size={17} />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                if (project.isDirectCompleted) {
                                  navigate(`/admin/completed-projects/${project.id}/edit`);
                                } else {
                                  navigate(`/admin/projects/${project.id}/edit?from=completed`);
                                }
                              }}
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
                              title="Edit Project"
                            >
                              <Icon name="edit" size={17} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(project.id, project.name)}
                              className="p-1.5 rounded-lg text-on-surface-variant hover:text-rose-600 hover:bg-surface-container transition-colors cursor-pointer"
                              title="Delete Project"
                            >
                              <Icon name="delete" size={17} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>

          {/* Table Footer: Reusable Pagination */}
          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={totalProjects}
            pageSize={PAGE_SIZE}
            onPageChange={(page) => setCurrentPage(page)}
            itemLabel="completed projects"
            isLoading={isLoading}
          />
        </div>
      )}
    </div>
  );
};

export default CompletedProjects;
