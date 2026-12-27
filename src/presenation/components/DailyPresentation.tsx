import React, { useEffect, useRef, useState } from "react";
import Select from "react-select";
import styles from "../style/DailyPresentation.module.css";
import type { DailyDeclare } from "../../domain/models/DailyDeclare";
import classNames from "classnames";
import {
  DECLARE_TYPES,
  DECLARE_TYPE_LABELS,
  type DeclareType,
} from "../../domain/models/DeclareType";
import { getDayTotal, toHours } from "../../domain/util/declareValues";

interface Props {
  daily: DailyDeclare;
  onUpdate: (updatedDaily: DailyDeclare) => void;
  editable?: boolean;
  statVerage: number;
}

const amountOptions = [1, 2, 3, 4, 5, 6,7,8,9,10,11].map((v) => ({
  value: v,
  label: v.toString(),
}));

const DailyPresentation: React.FC<Props> = ({
  daily,
  onUpdate,
  editable = true,
  statVerage,
}) => {
  const [isEdit, setIsEdit] = useState(false);
  const [localDaily, setLocalDaily] = useState(daily);

  const toggleEdit = () => {
    if (isEdit) {
      if (localDaily != daily) {
        onUpdate(localDaily);
      }
    }
    setIsEdit((prev) => !prev);
  };

  const handleChange = (key: DeclareType, value: number) => {
    const rounded = parseFloat(value.toFixed(2));
    setLocalDaily((prev) => ({ ...prev, [key]: rounded }));
  };
  const increase = (key: DeclareType) =>
    handleChange(key, toHours(localDaily[key]) + 0.1);

  const decrease = (key: DeclareType) =>
    handleChange(key, Math.max(toHours(localDaily[key]) - 0.1, 0));

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    const weekday = d.toLocaleDateString("en-GB", { weekday: "long" }); // full day name
    const date = d.toLocaleDateString("en-GB"); // dd/mm/yyyy
    return `${weekday} ${date}`;
  };

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEdit) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsEdit(false);
        setLocalDaily(daily);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isEdit, localDaily, onUpdate]);

  

 
  const getContainerBackgroundColor = () => {
    if (statVerage !== -1) {
      const progressPercentage =
        (getDayTotal(daily) / statVerage) * 100;

      if (progressPercentage >= 100) {
        return styles.progressSuccess; // ✅ not "progressSuccess"
      } else if (progressPercentage >= 50) {
        return styles.progressWarning;
      } else {
        return styles.progressDanger;
      }
    } else {
      return styles.progressDanger;
    }
  };
  return (
    <div
      ref={containerRef}
      className={classNames(
        styles.container,
        getContainerBackgroundColor(), // Dynamically apply background class
        isEdit ? styles.editMode : ""
      )}
    >
      {editable && (
        <div className={styles.toggleEdit} onClick={toggleEdit}>
          {isEdit ? "💾" : "✏️"}
        </div>
      )}
      <h3 className={styles.dateHeader}>{formatDate(daily.date)}</h3>

      <div className={styles.fieldsRow}>
        {DECLARE_TYPES.map((key) => {
          const value = toHours(localDaily[key]);
          return (
            <div className={styles.fieldBox} key={key}>
              <div className={styles.fieldLabel}>{DECLARE_TYPE_LABELS[key]}</div>
              {isEdit ? (
                <div className={styles.amountPicker}>
                  <button onClick={() => decrease(key)}>
                    -
                  </button>
                  <Select
                    options={amountOptions}
                    value={{ value, label: value.toString() }}
                    onChange={(selected) =>
                      handleChange(
                        key,
                        selected?.value || 0
                      )
                    }
                    classNamePrefix="amount-picker"
                  />
                  <button onClick={() => increase(key)}>
                    +
                  </button>
                </div>
              ) : (
                <div className={styles.fieldValue}>{value}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default DailyPresentation;
