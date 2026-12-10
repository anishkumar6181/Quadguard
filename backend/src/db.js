
const database = new Map();

// Create or get a table
function getTable(table) {
  if (!database.has(table)) {
    database.set(table, new Map());
  }

  return database.get(table);
}

// Get one item
export async function getItem(table, id) {
  const items = getTable(table);
  return items.get(id) || null;
}

// Insert new item
export async function putItem(table, item) {
  if (!item || !item.id) {
    throw new Error("Item ID is required");
  }

  const items = getTable(table);

  items.set(item.id, { ...item });

  return item;
}

// Get all items with optional filters
export async function listItems(table, filter = {}) {
  const items = Array.from(getTable(table).values());

  const filteredItems = items.filter((item) => {
    return Object.entries(filter).every(([key, value]) => {
      if (value === undefined || value === "") {
        return true;
      }

      return item[key] === value;
    });
  });

  return filteredItems.sort((a, b) => {
    const dateA = String(a.createdAt || a.updatedAt || "");
    const dateB = String(b.createdAt || b.updatedAt || "");

    return dateB.localeCompare(dateA);
  });
}

// Update existing item
export async function patchItem(table, id, fields) {
  const items = getTable(table);
  const existing = items.get(id);

  if (!existing) {
    return null;
  }

  const updated = { ...existing };

  for (const [key, value] of Object.entries(fields)) {
    if (key !== "id" && value !== undefined) {
      updated[key] = value;
    }
  }

  items.set(id, updated);

  return updated;
}

// Delete item
export async function deleteItem(table, id) {
  const items = getTable(table);

  return items.delete(id);
}
