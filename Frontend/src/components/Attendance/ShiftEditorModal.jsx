// Frontend/src/components/Attendance/ShiftEditorModal.jsx
import React, { useState } from 'react';

export default function ShiftEditorModal({ shiftData, isOpen, onClose, onSave }) {
  const [formData, setFormData] = useState(shiftData || {
    name: '',
    start_time: '09:00',
    end_time: '18:00',
    grace_period_mins: 15,
    is_active: true,
  });

  if (!isOpen) return null;

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...(formData._id ? { _id: formData._id } : {}),
      name: formData.name,
      start_time: formData.start_time || formData.startTime || '09:00',
      end_time: formData.end_time || formData.endTime || '18:00',
      grace_period_mins: Number(formData.grace_period_mins ?? formData.allowedLateness ?? 15),
      is_active: formData.is_active ?? formData.isActive ?? true,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" data-module="attendance">
      <div className="tracker-card shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between bg-surface-1/60">
          <div>
            <h3 className="text-base font-bold text-ink">
              {formData._id ? 'Edit Shift Configuration' : 'Create New Shift Profile'}
            </h3>
            <p className="text-xs text-ink-subtle mt-0.5">Configure shift timings and grace period</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-subtle hover:text-ink text-xl font-bold p-1 rounded-md transition-colors cursor-pointer"
          >
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          <div>
            <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase tracking-wider">Shift Profile Name *</label>
            <input
              type="text"
              required
              value={formData.name || ''}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="Enter shift name (e.g. General Shift)"
              className="lmx-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase">Start Time *</label>
              <input
                type="time"
                required
                value={formData.start_time || formData.startTime || '09:00'}
                onChange={(e) => handleChange('start_time', e.target.value)}
                className="lmx-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase">End Time *</label>
              <input
                type="time"
                required
                value={formData.end_time || formData.endTime || '18:00'}
                onChange={(e) => handleChange('end_time', e.target.value)}
                className="lmx-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-muted mb-1 uppercase">Grace Period (mins)</label>
              <input
                type="number"
                min={0}
                value={formData.grace_period_mins ?? formData.allowedLateness ?? 15}
                onChange={(e) => handleChange('grace_period_mins', Number(e.target.value))}
                className="lmx-input"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-hairline flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="tracker-btn-ghost cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="tracker-btn-brand cursor-pointer shadow-md"
            >
              Save Shift Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
