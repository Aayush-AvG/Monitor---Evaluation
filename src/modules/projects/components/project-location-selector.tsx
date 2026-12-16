
"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";

type District = {
  id: string;
  name: string;
};

type Province = {
  id: string;
  name: string;
  districts: District[];
};

type Props = {
  provinces: Province[];
  selectedProvinceIds: string[];
  selectedDistrictIds: string[];
  onProvincesChange: (ids: string[]) => void;
  onDistrictsChange: (ids: string[]) => void;
};

const PROVINCE_ORDER = [
  "Koshi",
  "Madhesh",
  "Bagmati",
  "Gandaki",
  "Lumbini",
  "Karnali",
  "Sudurpashchim",
];

function provinceLabel(name: string) {
  return name.endsWith("Pradesh") ? name : `${name} Pradesh`;
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase();
}

function MultiSelect({
  label,
  hint,
  placeholder,
  options,
  selectedIds,
  onChange,
  numberedOptions = false,
}: {
  label: string;
  hint: string;
  placeholder: string;
  options: { id: string; name: string; number?: number }[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  numberedOptions?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  const selected = useMemo(
    () => selectedIds
      .map((id) => options.find((option) => option.id === id))
      .filter((option): option is (typeof options)[number] => Boolean(option)),
    [options, selectedIds],
  );

  const available = useMemo(() => {
    const search = normalize(query);

    return options
      .filter((option) => !selectedIds.includes(option.id))
      .filter((option) => {
        if (!search) return true;

        const nameMatches = normalize(option.name).includes(search);
        const numberMatches =
          numberedOptions &&
          option.number !== undefined &&
          String(option.number).startsWith(search);

        return nameMatches || numberMatches;
      })
      .slice(0, 8);
  }, [options, query, selectedIds, numberedOptions]);

  function addOption(id: string) {
    if (!selectedIds.includes(id)) {
      onChange([...selectedIds, id]);
    }
    setQuery("");
  }

  function removeOption(id: string) {
    onChange(selectedIds.filter((selectedId) => selectedId !== id));
  }

  function commitQuery() {
    const value = normalize(query);
    if (!value) return;

    const exact = options.find((option) =>
      !selectedIds.includes(option.id) &&
      (
        normalize(option.name) === value ||
        (numberedOptions && String(option.number) === value)
      ),
    );

    if (exact) {
      addOption(exact.id);
      return;
    }

    if (available.length === 1) {
      addOption(available[0].id);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitQuery();
    }

    if (event.key === "Backspace" && !query && selectedIds.length > 0) {
      removeOption(selectedIds[selectedIds.length - 1]);
    }

    if (event.key === "Escape") {
      setFocused(false);
    }
  }

  return (
    <section className="project-location-section">
      <div className="project-location-heading">
        <label>{label}</label>
        <span>{selectedIds.length} selected</span>
      </div>

      <p className="planning-field-hint">{hint}</p>

      <div className="project-multiselect">
        {selected.length > 0 && (
          <div className="project-multiselect-chips">
            {selected.map((option) => (
              <span className="project-location-chip" key={option.id}>
                {numberedOptions && option.number !== undefined
                  ? `${option.number} · `
                  : ""}
                {option.name}

                <button
                  type="button"
                  aria-label={`Remove ${option.name}`}
                  onClick={() => removeOption(option.id)}
                >
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
        )}

        <input
          type="text"
          value={query}
          placeholder={placeholder}
          autoComplete="off"
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 120)}
          onChange={(event) => {
            const value = event.target.value;

            if (value.includes(",")) {
              const parts = value.split(",");
              const completed = parts.slice(0, -1);
              const remainder = parts[parts.length - 1];

              for (const part of completed) {
                const candidate = normalize(part);
                const match = options.find((option) =>
                  !selectedIds.includes(option.id) &&
                  (
                    normalize(option.name) === candidate ||
                    (numberedOptions &&
                      String(option.number) === candidate)
                  ),
                );

                if (match) {
                  selectedIds = [...selectedIds, match.id];
                  onChange(selectedIds);
                }
              }

              setQuery(remainder);
            } else {
              setQuery(value);
            }
          }}
          onKeyDown={handleKeyDown}
        />

        {focused && query.trim() && (
          <div className="project-multiselect-suggestions">
            {available.length > 0 ? (
              available.map((option, index) => (
                <button
                  type="button"
                  key={option.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => addOption(option.id)}
                >
                  <span>{option.name}</span>
                  <small>
                    {numberedOptions && option.number !== undefined
                      ? option.number
                      : index + 1}
                  </small>
                </button>
              ))
            ) : (
              <p>No matching options.</p>
            )}
          </div>
        )}
      </div>

      <div className="project-location-footer">
        <span>Press Enter or select a suggestion to add.</span>
        {selectedIds.length > 0 && (
          <button type="button" onClick={() => onChange([])}>
            Clear
          </button>
        )}
      </div>
    </section>
  );
}

export function ProjectLocationSelector({
  provinces,
  selectedProvinceIds,
  selectedDistrictIds,
  onProvincesChange,
  onDistrictsChange,
}: Props) {
  const provinceOptions = useMemo(
    () =>
      provinces
        .map((province) => {
          const shortName = province.name.replace(/\s+Pradesh$/i, "");
          const number = PROVINCE_ORDER.findIndex(
            (name) => name.toLowerCase() === shortName.toLowerCase(),
          ) + 1;

          return {
            id: province.id,
            name: provinceLabel(shortName),
            number: number > 0 ? number : undefined,
          };
        })
        .sort((a, b) => (a.number ?? 99) - (b.number ?? 99)),
    [provinces],
  );

  const selectedProvinces = provinces.filter((province) =>
    selectedProvinceIds.includes(province.id),
  );

  const districtOptions = useMemo(
    () =>
      selectedProvinces
        .flatMap((province) =>
          province.districts.map((district) => ({
            id: district.id,
            name: district.name,
          })),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [selectedProvinces],
  );

  function updateProvinces(ids: string[]) {
    const validDistrictIds = new Set(
      provinces
        .filter((province) => ids.includes(province.id))
        .flatMap((province) => province.districts.map((district) => district.id)),
    );

    onProvincesChange(ids);
    onDistrictsChange(
      selectedDistrictIds.filter((id) => validDistrictIds.has(id)),
    );
  }

  return (
    <div className="project-location-selector">
      <MultiSelect
        label="Provinces"
        hint="Search by province name or number. Separate selections with commas."
        placeholder="Type 1, Koshi, Bagmati..."
        options={provinceOptions}
        selectedIds={selectedProvinceIds}
        onChange={updateProvinces}
        numberedOptions
      />

      <MultiSelect
        label="Districts"
        hint={
          selectedProvinces.length
            ? `Showing districts from ${selectedProvinces.map((province) => province.name).join(", ")}.`
            : "Select provinces first to see their districts."
        }
        placeholder={
          selectedProvinces.length
            ? "Type a district name..."
            : "Select provinces first"
        }
        options={districtOptions}
        selectedIds={selectedDistrictIds}
        onChange={onDistrictsChange}
      />
    </div>
  );
}
