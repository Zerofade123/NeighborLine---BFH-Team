import { Icon, type IconName } from "@/components/ayllo/Icon";
import { categoryIcon, categoryLabel } from "@/lib/client/categories";
import type { Listing } from "@/lib/client/types";

import styles from "./item.module.css";

/** The one plain line every food item carries (CUNY focus). */
export const FOOD_LINE = "Sealed, unexpired food only. Check the label for allergens.";

/** Condition, category, pickup preference and description of an item, as a short list of facts. */
export function ItemFacts({ item, distance }: { item: Listing; distance?: string }) {
  const food = item.category === "food";
  const facts: { icon: IconName; label: string; value: string }[] = [
    { icon: categoryIcon(item.category), label: "Category", value: categoryLabel(item.category) },
  ];
  if (item.kind === "offer" && item.condition && item.condition !== "Not applicable") facts.push({ icon: "check", label: "Condition", value: item.condition });
  if (item.area) facts.push({ icon: "pin", label: "Neighborhood", value: item.area + (distance ? " · " + distance : "") });
  if (item.pickup) facts.push({ icon: "calendar", label: "Pickup", value: item.pickup });

  return (
    <div className={styles.facts}>
      {food ? (
        <p className={styles.food}>
          <Icon name="food" size="sm" />
          <span>{FOOD_LINE}</span>
        </p>
      ) : null}
      <dl className={styles.factList}>
        {facts.map((fact) => (
          <div key={fact.label} className={styles.fact}>
            <dt>
              <Icon name={fact.icon} size="sm" />
              <span>{fact.label}</span>
            </dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {item.description ? <p className={styles.description}>{item.description}</p> : null}
    </div>
  );
}
