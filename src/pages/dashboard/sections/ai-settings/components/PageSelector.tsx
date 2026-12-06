import { Facebook } from 'lucide-react';
import { Select } from '../../../../../global/components/ui';

export interface FacebookPage {
  page_id: string;
  page_name: string | null;
}

interface PageSelectorProps {
  pages: FacebookPage[];
  selectedPageId: string | null;
  onSelectPage: (pageId: string) => void;
}

export const PageSelector = ({ pages, selectedPageId, onSelectPage }: PageSelectorProps) => {
  const options = pages.map(page => ({
    value: page.page_id,
    label: page.page_name || 'Unnamed Page',
    description: page.page_id,
    icon: <Facebook className="w-4 h-4 text-blue-500" />
  }));

  return (
    <div className="w-full lg:w-[300px]">
      <Select
        options={options}
        value={selectedPageId || undefined}
        onChange={onSelectPage}
        placeholder="Select a page"
        className="w-full"
      />
    </div>
  );
};
