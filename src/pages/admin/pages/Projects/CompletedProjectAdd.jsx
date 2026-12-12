import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Icon from '../../../../components/Icon';
import { useToast } from '../../../../context/ToastContext';
import DateRangePicker from '../../../../components/DateRangePicker';
import { getProjectTypes } from '../../../../api/projectTypeService';
import { getClients, addClient } from '../../../../api/clientService';
import { getTechnologies } from '../../../../api/technologyService';
import {
  getProjectById,
  createProject,
  updateProject,
  mapProjectToFrontend,
  mapProjectToBackend,
  calculateTotalHoursFromDates
} from '../../../../api/projectService';

const SearchableSelect = ({
  id,
  value,
  onChange,
  options,
  placeholder,
  className = '',
  allowCustom = false,
  onCustomAdd = null,
  customAddLabel = '',
  dropdownClassName = 'max-h-60',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      setSearch(value || '');
    }
  }, [value, isOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearch(value || '');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [value]);

  const filteredOptions = (Array.isArray(options) ? options : []).filter((option) => {
    const text = typeof option === 'object' ? option.name : option;
    if (!search || search === value) return true;
    return String(text).toLowerCase().includes(search.toLowerCase());
  });

  const exactMatch = filteredOptions.some((opt) => {
    const text = typeof opt === 'object' ? opt.name : opt;
    return String(text).toLowerCase() === (search || '').trim().toLowerCase();
  });

  const handleSelect = (option) => {
    const val = typeof option === 'object' ? option.name : option;
    onChange(val);
    setSearch(val);
    setIsOpen(false);
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setSearch(val);
    setIsOpen(true);
  };

  const handleFocus = () => {
    setIsOpen(true);
    setSearch('');
  };

  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [search, isOpen]);

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setIsOpen(true);
        setSearch("");
        setHighlightedIndex(0);
        return;
      }
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev + 1;
        return next < filteredOptions.length ? next : 0;
      });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => {
        const next = prev - 1;
        return next >= 0 ? next : filteredOptions.length - 1;
      });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[highlightedIndex]);
        return;
      }
      if (filteredOptions.length > 0) {
        const exact = filteredOptions.find((opt) => {
          const text = typeof opt === 'object' ? opt.name : opt;
          return String(text).toLowerCase() === search.toLowerCase();
        });
        if (exact) {
          handleSelect(exact);
          return;
        }
      }
      if (allowCustom && search.trim()) {
        if (onCustomAdd) {
          onCustomAdd(search.trim());
        } else {
          onChange(search.trim());
        }
        setIsOpen(false);
      } else if (filteredOptions.length > 0) {
        handleSelect(filteredOptions[0]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearch(value || '');
      setHighlightedIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={search}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pr-10 cursor-text"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="absolute right-2 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface cursor-pointer flex items-center justify-center p-1 rounded-full hover:bg-surface-container transition-colors"
        >
          <Icon
            name="keyboard_arrow_down"
            size={20}
            className="transition-transform duration-200"
            style={{ transform: isOpen ? 'rotate(180deg)' : 'none' }}
          />
        </button>
      </div>

      {isOpen && (
        <div
          className={`absolute z-50 w-full mt-1 bg-white border border-outline-variant/30 rounded-lg shadow-lg overflow-y-auto scrollbar-thin py-1 ${dropdownClassName}`}
        >
          {filteredOptions.length > 0 ? (
            <>
              {filteredOptions.map((option, idx) => {
                const text = typeof option === 'object' ? option.name : option;
                const isSelected = text === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelect(option)}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    className={`w-full text-left px-4 py-2 text-sm transition-colors flex items-center justify-between ${
                      isHighlighted
                        ? "bg-primary/10 text-primary font-bold"
                        : isSelected
                        ? "text-primary font-bold bg-primary/5"
                        : "text-on-surface font-medium hover:bg-primary/5"
                    }`}
                  >
                    <span>{text}</span>
                    {isSelected && <Icon name="check" size={16} className="text-primary" />}
                  </button>
                );
              })}
              {allowCustom && search.trim() && !exactMatch && (
                <button
                  type="button"
                  onClick={() => {
                    if (onCustomAdd) {
                      onCustomAdd(search.trim());
                    } else {
                      onChange(search.trim());
                    }
                    setIsOpen(false);
                  }}
                  className="w-full text-left px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/10 flex items-center gap-2 border-t border-outline-variant/10 bg-primary/5 transition-colors cursor-pointer"
                >
                  <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary flex-shrink-0">
                    <Icon name="add" size={14} />
                  </div>
                  <span className="truncate">Add New "{search.trim()}" {customAddLabel ? `as ${customAddLabel}` : ''}</span>
                </button>
              )}
            </>
          ) : (
            allowCustom && search.trim() ? (
              <button
                type="button"
                onClick={() => {
                  if (onCustomAdd) {
                    onCustomAdd(search.trim());
                  } else {
                    onChange(search.trim());
                  }
                  setIsOpen(false);
                }}
                className="w-full text-left px-4 py-2.5 text-sm text-primary font-bold hover:bg-primary/10 flex items-center gap-2 bg-primary/5 transition-colors cursor-pointer"
              >
                <div className="w-5 h-5 rounded-full bg-primary/20 flex items-center justify-center text-primary flex-shrink-0">
                  <Icon name="add" size={14} />
                </div>
                <span className="truncate">Add New "{search.trim()}" {customAddLabel ? `as ${customAddLabel}` : ''}</span>
              </button>
            ) : (
              <div className="px-4 py-2 text-xs text-on-surface-variant/60 italic">
                No results found
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
};

const CompletedProjectAdd = () => {
  const navigate = useNavigate();
  const { projectId } = useParams();
  const isEditMode = !!projectId;
  const toast = useToast();
  const fileInputRef = useRef(null);

  // Form states
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [projectTypes, setProjectTypes] = useState([]);
  const [budget, setBudget] = useState('');
  const [budgetWithoutGst, setBudgetWithoutGst] = useState('');
  const [budgetWithGst, setBudgetWithGst] = useState('');
  const [budgetGstType, setBudgetGstType] = useState('');
  const [isBudgetNotApplicable, setIsBudgetNotApplicable] = useState(false);

  const handleNotApplicableToggle = (checked) => {
    setIsBudgetNotApplicable(checked);
    if (checked) {
      setBudget('Not Applicable');
      setBudgetWithoutGst('Not Applicable');
      setBudgetWithGst('Not Applicable');
      setBudgetGstType('');
    } else {
      setBudget('');
      setBudgetWithoutGst('');
      setBudgetWithGst('');
      setBudgetGstType('');
    }
  };
  const [client, setClient] = useState('');
  const [clientIdState, setClientIdState] = useState(null);
  const [clientsRawList, setClientsRawList] = useState([]);
  const [clientsList, setClientsList] = useState([]);

  // Quick Add Client modal state
  const [isAddClientModalOpen, setIsAddClientModalOpen] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [isSavingClient, setIsSavingClient] = useState(false);

  const handleOpenAddClient = (initialName = "") => {
    setNewClientName(initialName);
    setNewClientPhone("");
    setNewClientEmail("");
    setIsAddClientModalOpen(true);
  };

  const handleCloseAddClient = () => {
    setIsAddClientModalOpen(false);
    setNewClientName("");
    setNewClientPhone("");
    setNewClientEmail("");
  };

  const handleSaveNewClient = async (e) => {
    e.preventDefault();
    if (!newClientName.trim() || !newClientPhone.trim() || !newClientEmail.trim()) {
      toast.error("Please fill in all client fields");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const emailsList = newClientEmail.split(',').map(em => em.trim()).filter(Boolean);
    if (emailsList.length === 0) {
      toast.error("Please enter at least one email address");
      return;
    }
    for (const em of emailsList) {
      if (!emailRegex.test(em)) {
        toast.error(`Please enter a valid email address: "${em}"`);
        return;
      }
    }

    const phonesList = newClientPhone.split(',').map(p => p.trim()).filter(Boolean);
    if (phonesList.length === 0) {
      toast.error("Please enter at least one phone number");
      return;
    }

    const formattedEmail = emailsList.join(', ');
    const formattedPhone = phonesList.join(', ');

    try {
      setIsSavingClient(true);
      const payload = {
        clientName: newClientName.trim(),
        phone: formattedPhone,
        email: formattedEmail
      };
      const res = await addClient(payload);
      if (res.success && res.client) {
        const savedName = res.client.clientName;
        const savedId = res.client._id || res.client.id;
        setClientsRawList((prev) => [{ _id: savedId, clientName: savedName }, ...prev]);
        setClientsList((prev) => prev.includes(savedName) ? prev : [savedName, ...prev]);
        setClient(savedName);
        setClientIdState(savedId);
        toast.success(`Client "${savedName}" added and selected!`);
        handleCloseAddClient();
      }
    } catch (error) {
      console.error("Save client error:", error);
      toast.error(error.response?.data?.message || "Failed to add client");
    } finally {
      setIsSavingClient(false);
    }
  };
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [totalHours, setTotalHours] = useState('');
  const [projectUrl, setProjectUrl] = useState('');
  const [projectUrlName, setProjectUrlName] = useState('Live Project');
  const [technologies, setTechnologies] = useState([]);
  const [allAvailableTechs, setAllAvailableTechs] = useState([]);
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [existingUrls, setExistingUrls] = useState([]);
  const [existingModules, setExistingModules] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Fetch reference dropdown options (types, clients, techs)
  useEffect(() => {
    const fetchDropdowns = async () => {
      try {
        const [typesRes, clientsRes, techsRes] = await Promise.allSettled([
          getProjectTypes(),
          getClients(),
          getTechnologies()
        ]);

        if (typesRes.status === 'fulfilled' && typesRes.value?.success && typesRes.value?.data) {
          setProjectTypes(typesRes.value.data.map((item) => item.name));
        }

        if (clientsRes.status === 'fulfilled' && clientsRes.value?.success && clientsRes.value?.clients) {
          setClientsRawList(clientsRes.value.clients);
          setClientsList(clientsRes.value.clients.map((item) => item.clientName));
        }

        if (techsRes.status === 'fulfilled' && techsRes.value?.success && techsRes.value?.technologies) {
          setAllAvailableTechs(techsRes.value.technologies);
        }
      } catch (err) {
        console.error('Error fetching dropdown options:', err);
      }
    };
    fetchDropdowns();
  }, []);

  // Fetch project details in edit mode
  useEffect(() => {
    if (!isEditMode || !projectId) return;

    const fetchProjectDetails = async () => {
      setIsLoading(true);
      try {
        const res = await getProjectById(projectId);
        if (res.success && res.project) {
          const mapped = mapProjectToFrontend(res.project);
          setName(mapped.name || '');
          setType(mapped.type || '');
          setBudget(mapped.budget ? String(mapped.budget) : '');
          setBudgetWithoutGst(mapped.budgetWithoutGst ? String(mapped.budgetWithoutGst) : '');
          setBudgetWithGst(mapped.budgetWithGst ? String(mapped.budgetWithGst) : '');
          
          if (
            mapped.budget === 'Not Applicable' ||
            (typeof mapped.budget === 'string' && mapped.budget.toLowerCase() === 'not applicable') ||
            mapped.budgetWithoutGst === 'Not Applicable' ||
            (typeof mapped.budgetWithoutGst === 'string' && mapped.budgetWithoutGst.toLowerCase() === 'not applicable')
          ) {
            setIsBudgetNotApplicable(true);
            setBudget('Not Applicable');
            setBudgetWithoutGst('Not Applicable');
            setBudgetWithGst('Not Applicable');
            setBudgetGstType('');
          } else {
            setIsBudgetNotApplicable(false);
            if (mapped.budgetWithoutGst && mapped.budgetWithGst) {
              setBudgetGstType(
                Number(mapped.budget) === Number(mapped.budgetWithGst) ? 'With GST' : 'Without GST'
              );
            } else {
              setBudgetGstType('Without GST');
            }
          }

          setClient(mapped.client || '');
          setClientIdState(mapped.clientId || null);
          setStartDate(mapped.startDate || '');
          setEndDate(mapped.endDate || '');
          setTotalHours(mapped.actualHours || mapped.totalHours || '');
          setDescription(mapped.description || '');
          setImage(mapped.image || '');
          setTechnologies(mapped.technologies || []);
          setExistingModules(mapped.modules || []);
          setExistingUrls(mapped.urls || []);

          // Extract primary URL if available
          if (mapped.urls && mapped.urls.length > 0) {
            setProjectUrl(mapped.urls[0]?.url || '');
            setProjectUrlName(mapped.urls[0]?.name || 'Live Project');
          }
        } else {
          toast.error('Project not found');
          navigate('/admin/completed-projects');
        }
      } catch (err) {
        console.error('Error fetching project:', err);
        toast.error('Failed to load project details');
      } finally {
        setIsLoading(false);
      }
    };

    fetchProjectDetails();
  }, [isEditMode, projectId, navigate, toast]);

  // GST Calculation handler
  const handleBudgetChange = (amountStr, gstType) => {
    setBudget(amountStr);
    const amount = parseFloat(amountStr) || 0;
    if (gstType === 'Without GST') {
      setBudgetWithoutGst(amountStr);
      setBudgetWithGst(amount > 0 ? (amount * 1.18).toFixed(2) : '');
    } else if (gstType === 'With GST') {
      setBudgetWithGst(amountStr);
      setBudgetWithoutGst(amount > 0 ? (amount / 1.18).toFixed(2) : '');
    } else {
      setBudgetWithoutGst(amountStr);
      setBudgetWithGst(amount > 0 ? (amount * 1.18).toFixed(2) : '');
    }
  };

  const handleGstTypeChange = (newGstType) => {
    setBudgetGstType(newGstType);
    handleBudgetChange(budget, newGstType);
  };

  const handleAddTech = (techName) => {
    if (!techName || !techName.trim()) return;
    const trimmed = techName.trim();
    if (!technologies.includes(trimmed)) {
      setTechnologies((prev) => [...prev, trimmed]);
      toast.success(`Added ${trimmed}`);
    }
  };

  const handleRemoveTech = (techToRemove) => {
    setTechnologies((prev) => prev.filter((t) => t !== techToRemove));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file (PNG, JPG, WebP)');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Cover image size exceeds 5MB limit. Please upload an image smaller than 5MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result);
      toast.success('Project cover image selected');
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = (e) => {
    e.stopPropagation();
    setImage('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    toast.success('Cover image removed');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error('Project Name is required');
      return;
    }

    if (!startDate || !endDate) {
      toast.error('Please select both Start Date and End Date');
      return;
    }

    if (new Date(startDate) > new Date(endDate)) {
      toast.error('Start Date cannot be after End Date');
      return;
    }

    setIsSaving(true);

    try {
      // Build links array
      let updatedLinks = [...existingUrls];
      if (projectUrl.trim()) {
        const existingIdx = updatedLinks.findIndex(
          (l) => l.name === projectUrlName || l.url === projectUrl.trim()
        );
        const linkObj = {
          id: existingIdx >= 0 ? updatedLinks[existingIdx].id || Date.now().toString() : Date.now().toString(),
          name: projectUrlName.trim() || 'Live Project',
          url: projectUrl.trim(),
          date: new Date().toISOString(),
          uploadedBy: 'Admin',
        };

        if (existingIdx >= 0) {
          updatedLinks[existingIdx] = linkObj;
        } else if (updatedLinks.length === 0) {
          updatedLinks = [linkObj];
        } else {
          updatedLinks = [linkObj, ...updatedLinks];
        }
      }

      // Format total hours string
      let formattedHours = totalHours.trim();
      if (formattedHours && !isNaN(Number(formattedHours))) {
        formattedHours = `${formattedHours} hrs`;
      }

      const isNotApp = isBudgetNotApplicable || budget === 'Not Applicable' || (typeof budget === 'string' && budget.toLowerCase() === 'not applicable');
      const matchedClientObj = clientsRawList.find((c) =>
        (c.clientName || '').trim().toLowerCase() === (client || '').trim().toLowerCase()
      );
      const effectiveClientId = clientIdState || matchedClientObj?._id || matchedClientObj?.id || null;

      const projectData = {
        name: name.trim(),
        type: type.trim(),
        budget: isNotApp ? 'Not Applicable' : (parseFloat(budget) || 0),
        budgetWithoutGst: isNotApp ? 'Not Applicable' : (parseFloat(budgetWithoutGst) || 0),
        budgetWithGst: isNotApp ? 'Not Applicable' : (parseFloat(budgetWithGst) || 0),
        clientId: effectiveClientId,
        client: client.trim(),
        startDate,
        endDate,
        totalHours: formattedHours,
        actualHours: formattedHours,
        status: 'Completed',
        projectStatus: 'Completed',
        projectCategory: 'Existing Project',
        isDirectCompleted: true,
        image: image || '',
        description: description.trim(),
        technologies,
        urls: updatedLinks,
        modules: existingModules.map((m) => ({
          ...m,
          status: 'Completed',
          submodules: (m.submodules || []).map((sm) => ({
            ...sm,
            status: 'Completed',
          })),
        })),
      };

      const backendPayload = mapProjectToBackend(projectData);

      if (isEditMode) {
        const res = await updateProject(projectId, backendPayload);
        if (res.success) {
          toast.success('Completed Project updated successfully!');
          navigate('/admin/completed-projects');
        } else {
          toast.error(res.message || 'Failed to update project');
        }
      } else {
        const res = await createProject(backendPayload);
        if (res.success) {
          toast.success('Completed Project added successfully!');
          navigate('/admin/completed-projects');
        } else {
          toast.error(res.message || 'Failed to create project');
        }
      }
    } catch (err) {
      console.error('Error saving completed project:', err);
      toast.error(err.response?.data?.message || 'Failed to save completed project');
    } finally {
      setIsSaving(false);
    }
  };

  const techOptions = allAvailableTechs.filter((t) => !technologies.includes(t.name));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
          <p className="text-sm font-semibold text-on-surface-variant">Loading project details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant/70 mb-1">
            <span
              className="cursor-pointer hover:text-primary transition-colors"
              onClick={() => navigate('/admin/completed-projects')}
            >
              Completed Projects
            </span>
            <Icon name="chevron_right" size={12} className="pointer-events-none" />
            <span className="text-on-surface-variant font-bold">
              {isEditMode ? 'Edit Completed Project' : 'Add Completed Project'}
            </span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-on-surface">
            {isEditMode ? 'Edit Completed Project' : 'Add Completed Project'}
          </h2>
          <p className="text-body-md text-on-surface-variant mt-1">
            Enter the details, timeline, live project URL, and total development hours for this finished project.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/admin/completed-projects')}
          className="px-5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-lg text-label-md font-bold text-on-surface hover:bg-surface-container transition-colors cursor-pointer flex items-center gap-2 shadow-sm"
        >
          <Icon name="arrow_back" size={18} />
          Back to List
        </button>
      </div>

      {/* Main Form Container */}
      <form onSubmit={handleSubmit} className="bg-white rounded-lg border border-outline-variant/30 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left 2 Columns: Form Fields */}
            <div className="lg:col-span-2 space-y-5">
              {/* Row 1: Name and Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Project Name */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pName">
                    Project Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="pName"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm shadow-inner"
                    placeholder="e.g. Client Mobile Dashboard"
                    required
                  />
                </div>

                {/* Project Type */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pType">
                    Project Type
                  </label>
                  <SearchableSelect
                    id="pType"
                    value={type}
                    onChange={setType}
                    options={projectTypes}
                    placeholder="Search or select type"
                    allowCustom={true}
                    onCustomAdd={(newVal) => {
                      if (!projectTypes.includes(newVal)) {
                        setProjectTypes((prev) => [...prev, newVal]);
                      }
                      setType(newVal);
                    }}
                  />
                </div>
              </div>

              {/* Row 2: Budget & GST Type */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pBudget">
                    Budget (INR) {!isBudgetNotApplicable && <span className="text-rose-500">*</span>}
                  </label>
                  <label htmlFor="compBudgetNotApplicable" className="flex items-center gap-1.5 text-xs font-bold text-gray-600 cursor-pointer select-none">
                    <input
                      id="compBudgetNotApplicable"
                      type="checkbox"
                      checked={isBudgetNotApplicable}
                      onChange={(e) => handleNotApplicableToggle(e.target.checked)}
                      className="rounded text-primary focus:ring-primary h-4 w-4 cursor-pointer"
                    />
                    Not Applicable
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 relative">
                    <input
                      id="pBudget"
                      type={isBudgetNotApplicable ? "text" : "number"}
                      value={isBudgetNotApplicable ? "Not Applicable" : budget}
                      onChange={(e) => handleBudgetChange(e.target.value, budgetGstType)}
                      className={`w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm shadow-inner ${
                        isBudgetNotApplicable ? "bg-gray-100 text-gray-400 cursor-not-allowed" : ""
                      }`}
                      placeholder={isBudgetNotApplicable ? "Not Applicable" : "e.g. 500000"}
                      min="0"
                      disabled={isBudgetNotApplicable}
                      required={!isBudgetNotApplicable}
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <select
                      value={budgetGstType}
                      onChange={(e) => handleGstTypeChange(e.target.value)}
                      disabled={isBudgetNotApplicable}
                      className={`w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-semibold focus:outline-none focus:ring-2 focus:ring-primary text-sm cursor-pointer shadow-inner ${
                        isBudgetNotApplicable ? "bg-gray-100 text-gray-400 cursor-not-allowed opacity-60" : ""
                      }`}
                    >
                      <option value="" disabled>Choose GST Type...</option>
                      <option value="Without GST">Without GST</option>
                      <option value="With GST">With GST</option>
                    </select>
                  </div>
                </div>
                {isBudgetNotApplicable ? (
                  <p className="text-xs font-bold text-gray-500 mt-1 flex items-center gap-1.5">
                    <Icon name="info" size={14} />
                    Budget is marked as Not Applicable
                  </p>
                ) : budget && (
                  <p className="text-xs font-bold text-emerald-600 mt-1 flex items-center gap-1.5">
                    <Icon name="info" size={14} />
                    {budgetGstType === 'Without GST'
                      ? `Calculated With GST (18%): ₹${Number(budgetWithGst || 0).toLocaleString('en-IN')}`
                      : `Calculated Without GST: ₹${Number(budgetWithoutGst || 0).toLocaleString('en-IN')}`
                    }
                  </p>
                )}
              </div>

              {/* Row 3: Client & Timeline */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Client */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pClient">
                      Client
                    </label>
                    <button
                      type="button"
                      onClick={() => handleOpenAddClient("")}
                      className="text-xs text-primary font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="add_circle" size={14} />
                      Add Client
                    </button>
                  </div>
                  <SearchableSelect
                    id="pClient"
                    value={client}
                    onChange={(selectedName) => {
                      setClient(selectedName);
                      const found = clientsRawList.find((c) =>
                        (c.clientName || '').trim().toLowerCase() === (selectedName || '').trim().toLowerCase()
                      );
                      setClientIdState(found?._id || found?.id || null);
                    }}
                    options={clientsList}
                    placeholder="Search or select client"
                    allowCustom={true}
                    onCustomAdd={(typedName) => handleOpenAddClient(typedName)}
                    customAddLabel="Client"
                  />
                </div>

                {/* Project Timeline (Start - End) */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block">
                    Project Timeline (Start - End) <span className="text-rose-500">*</span>
                  </label>
                  <DateRangePicker
                    startDateStr={startDate}
                    endDateStr={endDate}
                    onChange={(start, end) => {
                      setStartDate(start);
                      setEndDate(end);
                    }}
                  />
                </div>
              </div>

              {/* Row 4: Extra fields - Actual Time & Project Live URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Actual Time Taken */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pHours">
                    Actual Time (Hours)
                  </label>
                  <div className="relative">
                    <input
                      id="pHours"
                      type="text"
                      value={totalHours}
                      onChange={(e) => setTotalHours(e.target.value.replace(/[^0-9.]/g, ''))}
                      className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pl-10 shadow-inner"
                      placeholder="e.g. 120 hrs or 120"
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none flex items-center justify-center">
                      <Icon name="schedule" size={18} />
                    </div>
                  </div>
                  <p className="text-[11px] text-on-surface-variant/70 italic">
                    Actual hours spent developing this project.
                  </p>
                </div>

                {/* Project Live URL */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pUrl">
                    Project Live URL / Web Link
                  </label>
                  <div className="relative">
                    <input
                      id="pUrl"
                      type="text"
                      value={projectUrl}
                      onChange={(e) => setProjectUrl(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm pl-10 shadow-inner"
                      placeholder="e.g. https://clientwebsite.com"
                    />
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none flex items-center justify-center">
                      <Icon name="link" size={18} />
                    </div>
                  </div>
                  <p className="text-[11px] text-on-surface-variant/70 italic">
                    Live demo, staging, or production URL.
                  </p>
                </div>
              </div>

              {/* Row 5: Technologies & Selected Tech Chips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Select Tech */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="techInput">
                    Technologies / Tech Stack
                  </label>
                  <SearchableSelect
                    id="techInput"
                    value=""
                    onChange={(val) => handleAddTech(val)}
                    options={techOptions}
                    placeholder="Search technology or type custom..."
                    allowCustom={true}
                  />
                </div>

                {/* Previews of added technologies */}
                <div className="space-y-1.5">
                  <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block">
                    Selected Technologies ({technologies.length})
                  </label>
                  <div className="flex flex-wrap gap-1.5 p-2 bg-surface-container-low border border-outline-variant/30 rounded-xl min-h-[46px] items-center shadow-inner">
                    {technologies.length > 0 ? (
                      technologies.map((tech) => (
                        <span
                          key={tech}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-primary text-white shadow-sm"
                        >
                          {tech}
                          <button
                            type="button"
                            onClick={() => handleRemoveTech(tech)}
                            className="w-4 h-4 rounded-full flex items-center justify-center hover:bg-white/25 transition-colors text-white font-bold leading-none cursor-pointer"
                            title={`Remove ${tech}`}
                          >
                            <Icon name="close" size={12} />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-on-surface-variant/60 italic px-2">
                        No technologies selected yet.
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Row 6: Project Description */}
              <div className="space-y-1.5">
                <label className="font-bold text-xs text-[#4b5563] uppercase tracking-wider block" htmlFor="pDesc">
                  Project Description & Deliverables
                </label>
                <textarea
                  id="pDesc"
                  rows="4"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-surface-container-low border border-outline-variant/30 rounded-xl text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm leading-relaxed shadow-inner"
                  placeholder="Enter detailed scopes, deliverables, features, or client feedback..."
                />
              </div>
            </div>

            {/* Right 1 Column: Cover Image Box */}
            <div className="space-y-4">
              <div className="bg-surface-container-lowest p-6 rounded-2xl border border-outline-variant/20 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm text-on-surface uppercase tracking-wider">Project Image</h4>
                  {image && (
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="text-xs font-bold text-rose-600 hover:text-rose-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Icon name="delete" size={14} />
                      Remove
                    </button>
                  )}
                </div>

                {/* Clickable Image Box */}
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-[4/3] w-full rounded-xl bg-surface-container flex items-center justify-center overflow-hidden border-2 border-dashed border-outline-variant/40 relative shadow-sm cursor-pointer group hover:border-primary/60 transition-all"
                  title="Click to Upload/Change Cover Image"
                >
                  {image ? (
                    <>
                      <img
                        src={
                          image.startsWith('data:') || image.startsWith('http')
                            ? image
                            : `${import.meta.env.VITE_IMAGE_URL || 'http://localhost:5000'}${image}`
                        }
                        alt="Project Preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.target.onerror = null;
                          e.target.src =
                            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=400&auto=format&fit=crop&q=60';
                        }}
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex flex-col items-center justify-center text-white">
                        <Icon name="photo_camera" size={32} />
                        <span className="text-xs font-bold mt-1.5">Change Image</span>
                      </div>
                    </>
                  ) : (
                    <div className="text-center p-6 flex flex-col items-center justify-center text-on-surface-variant group-hover:text-primary transition-colors duration-200">
                      <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mb-2 group-hover:scale-110 transition-transform">
                        <Icon name="cloud_upload" size={32} />
                      </div>
                      <p className="text-xs font-bold text-on-surface group-hover:text-primary">
                        Click to upload cover image
                      </p>
                      <p className="text-[11px] text-on-surface-variant/60 mt-0.5">
                        PNG, JPG, or WebP up to 10MB
                      </p>
                    </div>
                  )}
                </div>

                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleImageChange}
                  accept="image/*"
                  className="hidden"
                />

                {/* Badge explaining Completed status */}
                <div className="p-3.5 bg-emerald-50/80 border border-emerald-200/60 rounded-xl flex items-start gap-2.5">
                  <Icon name="verified" size={18} className="text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div className="text-xs text-emerald-800 font-medium leading-snug">
                    <strong className="font-bold text-emerald-900 block">Status: Completed</strong>
                    This project will automatically be recorded as finished in your Completed Projects showcase.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 md:px-8 py-4 bg-surface-container/20 border-t border-outline-variant/20 flex flex-col sm:flex-row justify-end items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/completed-projects')}
            className="w-full sm:w-auto px-6 py-2.5 border border-outline-variant/30 rounded-xl font-bold text-sm text-on-surface-variant hover:bg-surface-container-low transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="w-full sm:w-auto px-8 py-2.5 bg-primary text-white rounded-xl font-bold text-sm hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-lg shadow-primary/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Icon name="save" size={18} />
                <span>{isEditMode ? 'Update Completed Project' : 'Save Completed Project'}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Quick Add Client Modal */}
      {isAddClientModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={handleCloseAddClient} />

          <div className="bg-white rounded-xl shadow-2xl w-full max-w-[480px] overflow-hidden relative z-10 animate-toast-in border border-outline-variant/30">
            <div className="px-6 py-4 border-b border-outline-variant/20 flex justify-between items-center bg-gradient-to-r from-primary/5 to-transparent">
              <h3 className="text-title-md font-bold text-on-surface flex items-center gap-2">
                <Icon name="person_add" size={22} className="text-primary" />
                Add New Client
              </h3>
              <button
                type="button"
                onClick={handleCloseAddClient}
                className="text-on-surface-variant hover:text-on-surface p-1 rounded-lg hover:bg-surface-container transition-colors cursor-pointer flex items-center justify-center"
              >
                <Icon name="close" size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveNewClient} className="p-6 space-y-4">
              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="quickCompClientName">
                  Company Name <span className="text-primary">*</span>
                </label>
                <input
                  id="quickCompClientName"
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. Acme Corp"
                  required
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="quickCompClientPhone">
                  Phone Number <span className="text-primary">*</span>
                </label>
                <input
                  id="quickCompClientPhone"
                  type="text"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. +91 98765 43210, +91 91234 56789"
                  required
                />
                <p className="text-[11px] text-on-surface-variant/70">
                  You can enter multiple phone numbers separated by commas.
                </p>
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-sm text-[#4b5563]" htmlFor="quickCompClientEmail">
                  Email Address <span className="text-primary">*</span>
                </label>
                <input
                  id="quickCompClientEmail"
                  type="text"
                  value={newClientEmail}
                  onChange={(e) => setNewClientEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-surface-container-low border border-outline-variant/30 rounded-lg text-on-surface font-medium focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all text-sm"
                  placeholder="e.g. contact@acme.com, info@acme.com"
                  required
                />
                <p className="text-[11px] text-on-surface-variant/70">
                  You can enter multiple email addresses separated by commas.
                </p>
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-outline-variant/20">
                <button
                  type="button"
                  onClick={handleCloseAddClient}
                  className="px-5 py-2 border border-outline-variant/30 rounded-lg font-bold text-label-md hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingClient}
                  className="px-6 py-2 bg-primary text-white rounded-lg font-bold text-label-md hover:brightness-110 active:scale-[0.98] transition-all cursor-pointer shadow-md shadow-primary/10 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Icon name="save" size={18} />
                  {isSavingClient ? "Saving..." : "Save Client"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompletedProjectAdd;
