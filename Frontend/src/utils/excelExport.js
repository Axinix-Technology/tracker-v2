import axiosInstance from "@api/axiosInstance";

/**
 * Request server-side Excel (.xlsx) generation from the backend export endpoint
 * and trigger a browser download of the returned binary workbook.
 */
export async function downloadBackendExcel({
  columns = [],
  data = [],
  filename = "export",
  sheetName = "Report",
  entity = "excel_export",
  model,
}) {
  const response = await axiosInstance.post(
    "/export/excel/",
    { columns, data, filename, sheetName, entity, model: model || entity },
    { responseType: "blob" }
  );

  const blob = new Blob([response.data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  const safeName = String(filename || "export").replace(/\.xlsx$/i, "");
  link.setAttribute("download", `${safeName}.xlsx`);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
