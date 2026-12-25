import { render, screen } from '@testing-library/react-native';

import { UpcomingSection } from '../meetup/UpcomingSection';

it('has room for "+ Plan" below the title when large text needs it', async () => {
  const none = () => {};
  await render(
    <UpcomingSection
      items={[]}
      now={new Date(2026, 11, 23)}
      onPlan={none}
      onOpen={none}
      onOpenDate={none}
      onEdit={none}
      onDelete={none}
    />,
  );
  expect(screen.getByTestId('heading-upcoming')).toHaveStyle({ flexWrap: 'wrap' });
});
