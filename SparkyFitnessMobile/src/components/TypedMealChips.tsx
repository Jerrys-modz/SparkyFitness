import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { ParsedFoodTextItem } from '@workspace/shared';
import { formatLocalizedNumber } from '../localization';

interface TypedMealChipsProps {
  items: ParsedFoodTextItem[];
  /** Search for one of the foods on its own. */
  onPick: (name: string) => void;
}

/**
 * The foods found in a typed meal, one chip each. Tapping a chip searches that food alone; nothing is
 * logged from here. The amount shown is the one the person typed, never one the model estimated.
 */
const TypedMealChips: React.FC<TypedMealChipsProps> = ({ items, onPick }) => {
  const { t } = useTranslation();
  return (
    <View testID="typed-meal-chips" className="pb-2">
      <Text className="text-text-muted text-xs px-4 mb-1">
        {t('foodSearch.typedMeal.hint', {
          defaultValue: 'Found in your text on this iPhone. Tap one to search.',
        })}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
      >
        {items.map((item) => {
          const amount =
            item.quantity !== null
              ? `${formatLocalizedNumber(item.quantity)}${item.unit ? ` ${item.unit}` : ''} `
              : '';
          return (
            <Pressable
              key={`${item.name}-${item.quantity ?? ''}-${item.unit ?? ''}`}
              onPress={() => onPick(item.name)}
              className="bg-raised rounded-full px-3 py-1.5"
              accessibilityRole="button"
              accessibilityLabel={t('foodSearch.typedMeal.search', {
                defaultValue: 'Search for {{food}}',
                food: item.name,
              })}
            >
              <Text className="text-text-primary text-sm">
                {amount}
                {item.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default TypedMealChips;
