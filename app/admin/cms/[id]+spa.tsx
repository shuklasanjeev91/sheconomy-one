import { useParams } from 'one'

import { AdminCmsContentForm } from '~/features/admin/components/cms/AdminCmsContentForm'

export default function AdminCmsEditPage() {
  const { id } = useParams<{ id: string }>()
  return <AdminCmsContentForm contentId={id ?? null} />
}
