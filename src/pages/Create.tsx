import { useSearchParams } from 'react-router-dom';
import { occasionIdea } from '../marketing/occasions';
import MessageForm from '../components/sender/MessageForm';
import DashboardLayout from '../layouts/DashboardLayout';

const Create = () => {
  const [params] = useSearchParams();
  const initialMessage = occasionIdea(params.get('idea'));
  return (
    <DashboardLayout>
      <MessageForm key={initialMessage} initialMessage={initialMessage} />
    </DashboardLayout>
  );
};

export default Create;
