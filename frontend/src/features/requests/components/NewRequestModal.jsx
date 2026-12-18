import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Bookmark,
  BookmarkPlus,
  Building2,
  Camera,
  ChevronDown,
  Image as ImageIcon,
  Plus,
  Repeat2,
  Trash2,
  X
} from 'lucide-react';
import { Button } from '../../../components/Button.jsx';
import { DateInput } from '../../../components/DateInput.jsx';
import { Field } from '../../../components/Field.jsx';
import { Input } from '../../../components/Input.jsx';
import { Select } from '../../../components/Select.jsx';
import { Textarea } from '../../../components/Textarea.jsx';
import { useAsyncResource } from '../../../hooks/useAsyncResource.js';
import { useRealtime } from '../../../hooks/useSocket.jsx';
import { catalogApi } from '../../../services/catalogService.js';
import { suppliersApi } from '../../../services/suppliersService.js';
import { templatesApi } from '../../../services/templatesService.js';
import { toast } from '../../../store/toastStore.js';
import { isAdminRole, SOCKET_EVENTS } from '../../../utils/constants.js';
import { localDateInput, pluralize } from '../../../utils/format.js';
import { requestsApi } from '../services/requestsService.js';

const MAX_PHOTO_MB = 8;
const MAX_PHOTOS = 6;
const MAX_ITEMS = 30;
const EMPTY_ERRORS = {};

let keySeed = 0;
const nextKey = () => `row-${Date.now()}-${keySeed++}`;

function emptyItem() {
  return { key: nextKey(), quantity: '1', description: '' };
}

function initialForm(user) {
  return {
    areaId: user?.areaId ? String(user.areaId) : '',
    requestDate: localDateInput(),
    supplierContact: '',
    supplierDetails: '',
    notes: ''
  };
}

export function NewRequestModal({ open, onClose, onCreated, user, initialDraft = null }) {
  const isAdmin = isAdminRole(user?.role);
  const needsAreaPicker = isAdmin && !user?.areaId;

  const [form, setForm] = useState(() => initialForm(user));
  const [items, setItems] = useState(() => [emptyItem()]);
  const [itemErrors, setItemErrors] = useState({});
  const [photos, setPhotos] = useState([]);
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [deletingTemplateId, setDeletingTemplateId] = useState(null);
  const [errors, setErrors] = useState(EMPTY_ERRORS);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const galleryInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const photosRef = useRef([]);
  photosRef.current = photos;

  const selectedAreaId = user?.areaId ? String(user.areaId) : form.areaId;

  const areasResource = useAsyncResource(
    () => (open && needsAreaPicker ? catalogApi.areas() : Promise.resolve([])),
    [open, needsAreaPicker]
  );
  const activeAreas = useMemo(
    () => (areasResource.data || []).filter((area) => area.active),
    [areasResource.data]
  );

  const assigneesResource = useAsyncResource(
    () => (open ? requestsApi.assignees() : Promise.resolve([])),
    [open]
  );
  const purchasingCount = (assigneesResource.data || []).length;

  const suppliersResource = useAsyncResource(
    () => (open ? suppliersApi.list() : Promise.resolve([])),
    [open]
  );
  const savedSuppliers = suppliersResource.data || [];

  const templatesResource = useAsyncResource(
    () => (open ? templatesApi.list({ areaId: selectedAreaId || '' }) : Promise.resolve([])),
    [open, selectedAreaId]
  );
  const templates = templatesResource.data || [];

  // Mantiene sincronizada el área del usuario y los catálogos si un admin los edita en tiempo real.
  useEffect(() => {
    if (!open) return;
    setForm((previous) => ({
      ...previous,
      areaId: user?.areaId ? String(user.areaId) : previous.areaId
    }));
  }, [open, user?.areaId]);

  useRealtime([SOCKET_EVENTS.AREA_CHANGED], () => {
    if (open && needsAreaPicker) areasResource.refresh();
  });

  useRealtime([SOCKET_EVENTS.USER_UPDATED, SOCKET_EVENTS.USER_DELETED], () => {
    if (open) assigneesResource.refresh();
  });

  useRealtime([SOCKET_EVENTS.SUPPLIER_CHANGED], () => {
    if (open) suppliersResource.refresh();
  });

  useRealtime([SOCKET_EVENTS.TEMPLATE_CHANGED], () => {
    if (open) templatesResource.refresh();
  });

  const readAsDataUrl = (file) =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read_error'));
      reader.readAsDataURL(file);
    });

  useEffect(() => {
    if (!open) {
      setPhotos([]);
      return;
    }
    const baseForm = initialForm(user);
    if (initialDraft) {
      baseForm.supplierContact = initialDraft.supplierContact || '';
      baseForm.supplierDetails = initialDraft.supplierDetails || '';
      baseForm.notes = initialDraft.notes || '';
      if (!user?.areaId && initialDraft.areaId) {
        baseForm.areaId = String(initialDraft.areaId);
      }
      const draftItems =
        initialDraft.items?.length > 0
          ? initialDraft.items.map((entry) => ({
              key: nextKey(),
              quantity: String(entry.quantity || 1),
              description: entry.description || ''
            }))
          : [emptyItem()];
      setItems(draftItems);
      setOptionalOpen(
        Boolean(baseForm.supplierContact || baseForm.supplierDetails || baseForm.notes)
      );
    } else {
      setItems([emptyItem()]);
      setOptionalOpen(false);
    }
    setForm(baseForm);
    setSaveAsTemplate(false);
    setTemplateName('');
    setItemErrors({});
    setPhotos([]);
    setErrors(EMPTY_ERRORS);
    setFormError('');
    setSubmitting(false);
    if (galleryInputRef.current) galleryInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialDraft]);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event) => {
      if (event.key === 'Escape' && !submitting) onClose?.();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, submitting, onClose]);

  const applyTemplate = (tpl) => {
    if (!tpl) return;
    const loaded =
      tpl.items?.length > 0
        ? tpl.items.map((entry) => ({
            key: nextKey(),
            quantity: String(entry.quantity || 1),
            description: entry.description || ''
          }))
        : [emptyItem()];
    setItems(loaded);
    setItemErrors({});
    if (tpl.supplierContact || tpl.supplierDetails || tpl.notes) {
      setForm((prev) => ({
        ...prev,
        supplierContact: tpl.supplierContact || prev.supplierContact,
        supplierDetails: tpl.supplierDetails || prev.supplierDetails,
        notes: tpl.notes || prev.notes
      }));
      setOptionalOpen(true);
    }
    toast.info(`Lista “${tpl.name}” cargada (${loaded.length} productos).`);
  };

  const handleDeleteTemplate = async (event, tpl) => {
    event.stopPropagation();
    if (deletingTemplateId) return;
    setDeletingTemplateId(tpl.id);
    try {
      await templatesApi.remove(tpl.id);
      templatesResource.refresh();
      toast.info(`Lista frecuente “${tpl.name}” eliminada.`);
    } catch (error) {
      toast.error(error?.message || 'No se pudo eliminar la lista.');
    } finally {
      setDeletingTemplateId(null);
    }
  };

  const applySavedSupplier = (supplierId) => {
    const chosen = savedSuppliers.find((s) => String(s.id) === String(supplierId));
    if (!chosen) return;
    const detailsText = [chosen.name, chosen.category ? `(${chosen.category})` : '', chosen.notes]
      .filter(Boolean)
      .join(' · ');
    setForm((prev) => ({
      ...prev,
      supplierContact: chosen.phone || prev.supplierContact,
      supplierDetails: detailsText
    }));
  };

  const setField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: undefined }));
    setFormError('');
  };

  // ---------- Productos ----------
  const addItem = () => {
    if (items.length >= MAX_ITEMS) return;
    setItems((previous) => [...previous, emptyItem()]);
  };

  const removeItem = (key) => {
    setItems((previous) => (previous.length > 1 ? previous.filter((item) => item.key !== key) : previous));
    setItemErrors((previous) => {
      const next = { ...previous };
      delete next[key];
      return next;
    });
  };

  const setItemField = (key, field, value) => {
    setItems((previous) => previous.map((item) => (item.key === key ? { ...item, [field]: value } : item)));
    setItemErrors((previous) => {
      if (!previous[key]?.[field]) return previous;
      const next = { ...previous, [key]: { ...previous[key], [field]: undefined } };
      return next;
    });
    setFormError('');
  };

  const stepQuantity = (key, delta) => {
    const item = items.find((current) => current.key === key);
    if (!item) return;
    const current = Number.parseInt(item.quantity, 10) || 0;
    setItemField(key, 'quantity', String(Math.max(1, current + delta)));
  };

  // ---------- Fotografías ----------
  const isImageFile = (file) => {
    if (file.type && file.type.startsWith('image/')) return true;
    return /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name || '');
  };

  const handlePhotosChange = async (event) => {
    const input = event.target;
    const fileList = Array.from(input.files || []);
    if (fileList.length === 0) return;

    let photoError = '';
    const accepted = [];
    for (const file of fileList) {
      if (!isImageFile(file)) {
        photoError = 'Selecciona solo imágenes (JPG, PNG, WEBP, etc.).';
        continue;
      }
      if (file.size > MAX_PHOTO_MB * 1024 * 1024) {
        photoError = `Cada foto debe pesar menos de ${MAX_PHOTO_MB} MB.`;
        continue;
      }
      accepted.push(file);
    }

    const room = MAX_PHOTOS - photosRef.current.length;
    if (accepted.length > room) {
      photoError = `Puedes subir hasta ${MAX_PHOTOS} fotografías por solicitud.`;
    }

    const toProcess = accepted.slice(0, Math.max(0, room));
    const added = [];
    for (const rawFile of toProcess) {
      try {
        const buffer = await rawFile.arrayBuffer();
        const mimeType = rawFile.type && rawFile.type.startsWith('image/') ? rawFile.type : 'image/jpeg';
        const safeName = rawFile.name || `foto-${Date.now()}.jpg`;
        const memoryFile = new File([buffer], safeName, { type: mimeType });
        const previewUrl = await readAsDataUrl(memoryFile);
        added.push({
          key: nextKey(),
          file: memoryFile,
          url: previewUrl
        });
      } catch {
        photoError = 'No se pudo leer una de las fotografías. Intenta seleccionarla de nuevo.';
      }
    }

    input.value = '';

    if (added.length > 0) setPhotos((previous) => [...previous, ...added]);
    setErrors((previous) => ({ ...previous, photos: photoError || undefined }));
    setFormError('');
  };

  const removePhoto = (key) => {
    setPhotos((previous) => previous.filter((photo) => photo.key !== key));
    setFormError('');
  };

  // ---------- Validación y envío ----------
  const validate = () => {
    const next = {};
    if (!selectedAreaId) next.areaId = 'Selecciona el área solicitante.';
    if (!form.requestDate) next.requestDate = 'La fecha es obligatoria.';
    if (photos.length === 0) {
      next.photos = 'Agrega al menos una fotografía de lo solicitado.';
    } else if (photos.length > MAX_PHOTOS) {
      next.photos = `Puedes subir hasta ${MAX_PHOTOS} fotografías por solicitud.`;
    }

    const nextItemErrors = {};
    if (items.length === 0) {
      next.items = 'Agrega al menos un producto.';
    }
    for (const item of items) {
      const rowErrors = {};
      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        rowErrors.quantity = 'Cantidad inválida.';
      }
      if (!item.description.trim() || item.description.trim().length < 2) {
        rowErrors.description = 'Describe el producto.';
      }
      if (Object.keys(rowErrors).length > 0) nextItemErrors[item.key] = rowErrors;
    }
    if (Object.keys(nextItemErrors).length > 0) {
      next.items = 'Revisa los productos marcados.';
    }

    setErrors(next);
    setItemErrors(nextItemErrors);
    return Object.keys(next).length === 0 && Object.keys(nextItemErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError('');
    if (!validate()) return;

    const payload = new FormData();
    if (needsAreaPicker) payload.append('areaId', selectedAreaId);
    payload.append(
      'items',
      JSON.stringify(
        items.map((item) => ({
          quantity: Number(item.quantity),
          description: item.description.trim()
        }))
      )
    );
    payload.append('requestDate', form.requestDate);
    payload.append('supplierContact', form.supplierContact.trim());
    payload.append('supplierDetails', form.supplierDetails.trim());
    payload.append('notes', form.notes.trim());
    for (const photo of photos) {
      payload.append('photos', photo.file, photo.file.name || 'foto.jpg');
    }

    setSubmitting(true);
    try {
      const created = await requestsApi.create(payload);
      if (saveAsTemplate && templateName.trim().length >= 2) {
        try {
          await templatesApi.create({
            areaId: selectedAreaId ? Number(selectedAreaId) : undefined,
            name: templateName.trim(),
            items: items.map((item) => ({
              quantity: Number(item.quantity),
              description: item.description.trim()
            })),
            supplierContact: form.supplierContact.trim(),
            supplierDetails: form.supplierDetails.trim(),
            notes: form.notes.trim()
          });
        } catch {
          // No bloquea la solicitud ya creada si falla guardar la plantilla.
        }
      }
      onCreated?.(created);
    } catch (error) {
      const detail = error?.details?.[0];
      if (detail?.field) {
        const field = detail.field;
        if (field.startsWith('items')) {
          const match = field.match(/^items\.(\d+)\.(\w+)$/);
          if (match) {
            const index = Number(match[1]);
            const itemKey = items[index]?.key;
            if (itemKey) {
              setItemErrors((previous) => ({
                ...previous,
                [itemKey]: { ...previous[itemKey], [match[2]]: detail.message }
              }));
            }
          }
        } else if (field === 'photos' || field === 'photo') {
          setErrors((previous) => ({ ...previous, photos: detail.message }));
        } else {
          setErrors((previous) => ({ ...previous, [field]: detail.message }));
        }
      }
      setFormError(error?.message || 'No se pudo enviar la solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  const filledOptionalCount = [form.supplierContact, form.supplierDetails, form.notes].filter((v) =>
    v.trim()
  ).length;
  const validProductsCount = items.filter((item) => item.description.trim().length > 0).length;

  return createPortal(
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (!submitting && event.target === event.currentTarget) onClose?.();
      }}
    >
      <section
        className="sheet-panel sheet-panel-newreq"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-req-sheet-title"
      >
        <div className="sheet-handle-wrap" aria-hidden="true">
          <span className="sheet-handle" />
        </div>

        <header className="sheet-header">
          <div className="newreq-head-title">
            <h2 id="new-req-sheet-title" className="sheet-title">
              Nueva solicitud
            </h2>
            {user?.areaName ? <span className="newreq-area-pill">Área: {user.areaName}</span> : null}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-ghost"
            onClick={() => (!submitting ? onClose?.() : null)}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </header>

        <form id="new-request-form" className="newreq-form-wrap" onSubmit={handleSubmit} noValidate>
          <div className="sheet-body newreq-body">
            {formError ? (
              <div className="alert alert-error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <p>{formError}</p>
              </div>
            ) : null}

            {initialDraft?.id ? (
              <div className="newreq-repeat-banner">
                <Repeat2 size={15} aria-hidden="true" />
                <span>
                  Repitiendo solicitud <strong>#{initialDraft.id}</strong> · revisa cantidades y agrega al
                  menos una foto.
                </span>
              </div>
            ) : null}

            {templates.length > 0 ? (
              <section className="newreq-templates-box">
                <div className="newreq-templates-head">
                  <span>
                    <Bookmark size={14} aria-hidden="true" /> Listas frecuentes
                  </span>
                  <small>Toca una lista para llenar los productos</small>
                </div>
                <div className="newreq-templates-strip">
                  {templates.map((tpl) => (
                    <div key={tpl.id} className="newreq-template-chip">
                      <button
                        type="button"
                        className="newreq-template-chip-main"
                        onClick={() => applyTemplate(tpl)}
                        disabled={submitting}
                      >
                        <strong>{tpl.name}</strong>
                        <span>{tpl.items.length} prod.</span>
                      </button>
                      <button
                        type="button"
                        className="newreq-template-chip-del"
                        onClick={(event) => handleDeleteTemplate(event, tpl)}
                        disabled={deletingTemplateId === tpl.id}
                        aria-label={`Eliminar lista ${tpl.name}`}
                        title="Eliminar lista frecuente"
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="newreq-meta-card">
              {needsAreaPicker ? (
                <div className="newreq-meta-tile is-full">
                  <label htmlFor="request-area" className="newreq-tile-label">
                    Área solicitante <span className="req-star">*</span>
                  </label>
                  <Select
                    id="request-area"
                    value={form.areaId}
                    onChange={(event) => setField('areaId', event.target.value)}
                    placeholder={areasResource.status === 'loading' ? 'Cargando áreas…' : 'Selecciona un área'}
                    disabled={submitting || areasResource.status === 'loading'}
                    invalid={Boolean(errors.areaId)}
                  >
                    {activeAreas.map((area) => (
                      <option key={area.id} value={String(area.id)}>
                        {area.name}
                      </option>
                    ))}
                  </Select>
                  {errors.areaId ? <p className="field-error">{errors.areaId}</p> : null}
                </div>
              ) : null}

              <div className="newreq-meta-pair">
                <div className="newreq-meta-tile">
                  <span className="newreq-tile-label">Enviar a</span>
                  <div className="newreq-assignee-row">
                    <span className="newreq-mini-avatar" aria-hidden="true">
                      <Building2 size={14} />
                    </span>
                    <div className="newreq-dest-copy">
                      <strong>Depto. de Compras</strong>
                      <small>
                        {purchasingCount > 0
                          ? `Todo el equipo (${purchasingCount})`
                          : 'Equipo de Compras'}
                      </small>
                    </div>
                  </div>
                </div>

                <div className={`newreq-meta-tile ${errors.requestDate ? 'has-error' : ''}`}>
                  <label htmlFor="request-date" className="newreq-tile-label">
                    Fecha requerida <span className="req-star">*</span>
                  </label>
                  <DateInput
                    id="request-date"
                    value={form.requestDate}
                    placeholder="Elegir fecha"
                    clearable={false}
                    disabled={submitting}
                    onChange={(value) => setField('requestDate', value)}
                  />
                  {errors.requestDate ? <p className="field-error">{errors.requestDate}</p> : null}
                </div>
              </div>
            </div>

            <section className="newreq-section">
              <div className="newreq-section-head">
                <h3>Productos a comprar ({items.length})</h3>
              </div>

              {errors.items ? (
                <p className="field-error" role="alert">
                  {errors.items}
                </p>
              ) : null}

              <div className="newreq-items-list">
                {items.map((item, index) => {
                  const rowErrors = itemErrors[item.key] || {};
                  const hasRowError = Boolean(rowErrors.quantity || rowErrors.description);
                  return (
                    <div
                      className={`newreq-item-card ${hasRowError ? 'has-error' : ''}`}
                      key={item.key}
                    >
                      <div className="newreq-item-row">
                        <div className="newreq-stepper" aria-label={`Cantidad producto ${index + 1}`}>
                          <button
                            type="button"
                            className="newreq-step-btn"
                            onClick={() => stepQuantity(item.key, -1)}
                            aria-label={`Disminuir cantidad del producto ${index + 1}`}
                            disabled={submitting}
                          >
                            −
                          </button>
                          <input
                            id={`item-quantity-${item.key}`}
                            type="number"
                            inputMode="numeric"
                            min="1"
                            step="1"
                            className="newreq-step-input"
                            value={item.quantity}
                            onChange={(event) => setItemField(item.key, 'quantity', event.target.value)}
                            aria-label={`Cantidad del producto ${index + 1}`}
                            disabled={submitting}
                          />
                          <button
                            type="button"
                            className="newreq-step-btn"
                            onClick={() => stepQuantity(item.key, 1)}
                            aria-label={`Aumentar cantidad del producto ${index + 1}`}
                            disabled={submitting}
                          >
                            +
                          </button>
                        </div>

                        <input
                          id={`item-description-${item.key}`}
                          type="text"
                          maxLength={200}
                          className="newreq-item-input"
                          placeholder={index === 0 ? 'Ej. Tomate saladet 5 kg' : 'Describe el producto…'}
                          aria-label={`Descripción del producto ${index + 1}`}
                          value={item.description}
                          onChange={(event) => setItemField(item.key, 'description', event.target.value)}
                          disabled={submitting}
                        />

                        {items.length > 1 ? (
                          <button
                            type="button"
                            className="newreq-item-delete"
                            onClick={() => removeItem(item.key)}
                            disabled={submitting}
                            aria-label={`Quitar producto ${index + 1}`}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>

                      {hasRowError ? (
                        <p className="field-error newreq-row-error">
                          {rowErrors.quantity || rowErrors.description}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {items.length < MAX_ITEMS ? (
                <button
                  type="button"
                  className="newreq-add-item-btn"
                  onClick={addItem}
                  disabled={submitting}
                >
                  <Plus size={17} aria-hidden="true" />
                  <span>Agregar otro producto</span>
                </button>
              ) : null}
            </section>

            <section className="newreq-section">
              <div className="newreq-section-head">
                <h3>
                  Fotografías ({photos.length}/{MAX_PHOTOS}) <span className="req-star">*</span>
                </h3>
                <span className="newreq-hint-inline">Se optimizan a .webp</span>
              </div>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="visually-hidden"
                onChange={handlePhotosChange}
                disabled={submitting}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                multiple
                className="visually-hidden"
                onChange={handlePhotosChange}
                disabled={submitting}
              />

              <div className="newreq-photo-strip">
                {photos.map((photo, index) => (
                  <div className="newreq-photo-tile" key={photo.key}>
                    <img src={photo.url} alt={`Vista previa ${index + 1}`} />
                    <button
                      type="button"
                      className="newreq-photo-remove"
                      onClick={() => removePhoto(photo.key)}
                      disabled={submitting}
                      aria-label={`Quitar fotografía ${index + 1}`}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                ))}

                {photos.length < MAX_PHOTOS ? (
                  <>
                    <button
                      type="button"
                      className={`newreq-photo-action ${errors.photos ? 'has-error' : ''}`}
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={submitting}
                    >
                      <Camera size={22} aria-hidden="true" />
                      <span>Tomar foto</span>
                    </button>
                    <button
                      type="button"
                      className={`newreq-photo-action ${errors.photos ? 'has-error' : ''}`}
                      onClick={() => galleryInputRef.current?.click()}
                      disabled={submitting}
                    >
                      <ImageIcon size={22} aria-hidden="true" />
                      <span>Galería</span>
                    </button>
                  </>
                ) : null}
              </div>

              {errors.photos ? (
                <p className="field-error" role="alert">
                  {errors.photos}
                </p>
              ) : null}
            </section>

            <div className="newreq-accordion">
              <button
                type="button"
                className="newreq-accordion-trigger"
                onClick={() => setOptionalOpen((prev) => !prev)}
                aria-expanded={optionalOpen}
              >
                <span className="newreq-accordion-label">
                  <span>Datos del proveedor y notas (Opcional)</span>
                  {filledOptionalCount > 0 ? (
                    <span className="newreq-accordion-badge">{filledOptionalCount}</span>
                  ) : null}
                </span>
                <ChevronDown
                  size={18}
                  className={`newreq-accordion-chevron ${optionalOpen ? 'is-open' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {optionalOpen ? (
                <div className="newreq-accordion-body">
                  {savedSuppliers.length > 0 ? (
                    <Field label="Elegir proveedor guardado" htmlFor="request-saved-supplier">
                      <Select
                        id="request-saved-supplier"
                        value=""
                        onChange={(event) => applySavedSupplier(event.target.value)}
                        placeholder="Seleccionar del catálogo de proveedores…"
                        disabled={submitting}
                      >
                        {savedSuppliers.map((sup) => (
                          <option key={sup.id} value={String(sup.id)}>
                            {sup.name}
                            {sup.category ? ` · ${sup.category}` : ''}
                            {sup.phone ? ` (${sup.phone})` : ''}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : null}

                  <div className="form-grid">
                    <Field label="Contacto del proveedor" htmlFor="request-contact">
                      <Input
                        id="request-contact"
                        type="text"
                        maxLength={120}
                        placeholder="Nombre y teléfono"
                        value={form.supplierContact}
                        onChange={(event) => setField('supplierContact', event.target.value)}
                        disabled={submitting}
                      />
                    </Field>

                    <Field label="Datos del proveedor" htmlFor="request-supplier">
                      <Input
                        id="request-supplier"
                        type="text"
                        maxLength={300}
                        placeholder="Empresa, dirección o RFC"
                        value={form.supplierDetails}
                        onChange={(event) => setField('supplierDetails', event.target.value)}
                        disabled={submitting}
                      />
                    </Field>
                  </div>

                  <Field label="Observaciones adicionales" htmlFor="request-notes">
                    <Textarea
                      id="request-notes"
                      rows={2}
                      maxLength={500}
                      placeholder="Horario de entrega, urgencia, marca preferida…"
                      value={form.notes}
                      onChange={(event) => setField('notes', event.target.value)}
                      disabled={submitting}
                    />
                  </Field>
                </div>
              ) : null}
            </div>
            <div className="newreq-save-template">
              <label className="newreq-save-template-toggle" htmlFor="newreq-save-tpl-check">
                <input
                  id="newreq-save-tpl-check"
                  type="checkbox"
                  checked={saveAsTemplate}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setSaveAsTemplate(checked);
                    if (checked && !templateName) {
                      setTemplateName(user?.areaName ? `Lista semanal ${user.areaName}` : 'Lista frecuente');
                    }
                  }}
                  disabled={submitting}
                />
                <BookmarkPlus size={15} aria-hidden="true" />
                <span>Guardar estos productos como lista frecuente</span>
              </label>
              {saveAsTemplate ? (
                <Input
                  type="text"
                  maxLength={100}
                  placeholder="Nombre de la lista (ej. Pedido semanal Cocina)"
                  value={templateName}
                  onChange={(event) => setTemplateName(event.target.value)}
                  disabled={submitting}
                />
              ) : null}
            </div>
          </div>

          <footer className="sheet-footer newreq-footer">
            <Button variant="secondary" onClick={() => (!submitting ? onClose?.() : null)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" loading={submitting} className="newreq-submit-btn">
              {submitting
                ? 'Enviando…'
                : `Enviar a Compras (${pluralize(validProductsCount || items.length, 'producto')})`}
            </Button>
          </footer>
        </form>
      </section>
    </div>,
    document.body
  );
}
