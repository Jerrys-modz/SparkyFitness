import { Linking } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import RecipeDetailsCard from '../../../src/components/recipes/RecipeDetailsCard';

describe('RecipeDetailsCard', () => {
  it('renders nothing for a plain meal', () => {
    const screen = render(
      <RecipeDetailsCard meal={{ tags: [], recipe_steps: [] }} />
    );
    expect(screen.queryByText('Recipe')).toBeNull();
  });

  it('shows times, tags, numbered steps, timers and opens the source', () => {
    const openURL = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValue(undefined as never);
    const screen = render(
      <RecipeDetailsCard
        meal={{
          prep_minutes: 10,
          cook_minutes: 15,
          tags: ['Dinner'],
          source_url: 'https://example.com/pasta',
          recipe_steps: [
            { text: 'Make the sauce', section: 'Sauce', timer_seconds: 600 },
            { text: 'Cook the pasta', section: null, timer_seconds: 90 },
          ],
        }}
      />
    );
    expect(screen.getByText('Total 25 min')).toBeTruthy();
    expect(screen.getByText('Dinner')).toBeTruthy();
    expect(screen.getByText('Sauce')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByText('10 min')).toBeTruthy();
    expect(screen.getByText('1 min 30 s')).toBeTruthy();

    fireEvent.press(screen.getByText('Open the original recipe'));
    expect(openURL).toHaveBeenCalledWith('https://example.com/pasta');
    openURL.mockRestore();
  });
});
