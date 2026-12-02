import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axiosInstance from "../../api/axiosInstance";
import TableGenerator from "../Common/TableGenerator";
import { entityFormPath } from "../../utils/formRoutes";
import { getUserFriendlyError } from "../../utils/formatters";
import FormDraftBanner from "../Forms/FormDraftBanner";
import toast from "react-hot-toast";

const singularizeTitle = (t = "") =>
  t.replace(/ies$/i, "y").replace(/s$/i, "");

/**
 * List-only master data view. Forms live at `{basePath}/form`.
 */
const MasterDataListView = ({ config }) => {
  const navigate = useNavigate();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const {
    model,
    title,
    subtitle,
    basePath,
    list = {},
    singularName,
    readOnly = false,
    fields = [],
    tabs = [],
    addLabel = `Add ${singularName || singularizeTitle(title)}`,
  } = config;

  const canCreate = !readOnly && ((fields?.length || 0) > 0 || (tabs?.length || 0) > 0);
  const itemLabel = (singularName || singularizeTitle(title)).toLowerCase();

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const payload = {
        limit: 1000,
        ...(list.populateFields ? { populate: list.populateFields } : {})
      };
      const res = await axiosInstance.post(`/populate/read/${model}`, payload);
      let rows = res.data?.data || [];
      if (list.cleanData) rows = rows.map(list.cleanData);
      if (list.mapTableData) rows = rows.map(list.mapTableData);
      setData(rows);
    } catch (err) {
      const msg = getUserFriendlyError(err, list.fetchError || `Failed to load ${title.toLowerCase()}`);
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [model]);

  const goToForm = (target) => {
    const id = typeof target === "object" && target !== null ? (target._id || target.id) : target;
    navigate(entityFormPath(basePath, id));
  };

  const handleDelete = async (row) => {
    const id = row._id || row.id;
    const msg =
      typeof list.confirmDelete === "function"
        ? list.confirmDelete(row)
        : list.confirmDelete || "Are you sure you want to delete this item?";
    if (!window.confirm(msg)) return;
    try {
      await axiosInstance.delete(`/populate/delete/${model}/${id}`);
      toast.success(list.deleteSuccess || "Deleted successfully");
      fetchData();
    } catch (err) {
      toast.error(getUserFriendlyError(err, list.deleteError || "Delete failed"));
    }
  };

  return (
    <div className="px-4 py-3 sm:px-6 sm:py-4 space-y-3 bg-canvas min-h-full">
      <FormDraftBanner
        model={model}
        formPath={entityFormPath(basePath)}
        label={itemLabel}
      />
      <div className="flex justify-between items-center gap-3 flex-wrap pb-3 border-b border-line">
        <div>
          <h1 className="text-xl font-bold text-ink tracking-tight">{title}</h1>
          {subtitle && <p className="text-ink-muted text-xs mt-0.5">{subtitle}</p>}
        </div>
        {canCreate && (
          <button type="button" onClick={() => goToForm()} className="tracker-btn-accent px-4 py-2 whitespace-nowrap">
            {addLabel}
          </button>
        )}
      </div>

      <div className="overflow-hidden">
        <TableGenerator
          title={title}
          data={data}
          customColumns={list.customColumns}
          hiddenColumns={list.hiddenColumns || ["_id", "createdAt", "updatedAt", "__v"]}
          onEdit={(row) => goToForm(row)}
          onDelete={list.disableDelete ? undefined : handleDelete}
          customRender={list.customRender}
          loading={loading}
          error={error}
          onRetry={fetchData}
        />
      </div>
    </div>
  );
};

export default MasterDataListView;
