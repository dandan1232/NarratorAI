import { useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppStore } from '../stores/useAppStore';
import { Companion, FigureId, ModelApiFormat } from '../types';
import { FigurePicker } from '../components/FigurePicker';
import { FigureStage } from '../components/FigureStage';
import { getFigure } from '../figures/catalog';
import { motion, AnimatePresence } from 'framer-motion';
import {
  User,
  KeyRound,
  Heart,
  Sparkles,
  MessageCircle,
  ArrowRight,
  ArrowLeft,
  Check,
  Wand2,
} from 'lucide-react';
import {
  createInitialCharacterCard,
  createInitialAffection,
  createInitialMemory,
  createInitialRelationshipSystem,
  createInitialEmotionalDepthSystem,
  getRandomOpeningStrategy,
  createInitialAchievementSystem,
  createInitialWorldState,
} from '../utils/characterAnalyzer';
import { hasUsableModelConfig, normalizeModelConfig } from '../utils/modelConfig';

const steps = [
  { id: 1, title: '模型配置', icon: KeyRound },
  { id: 2, title: '昵称设置', icon: User },
  { id: 3, title: '选择伙伴', icon: Heart },
  { id: 4, title: '形象与性格', icon: Sparkles },
  { id: 5, title: '开始聊天', icon: MessageCircle },
];

const companionTemplates = [
  {
    id: 'boyfriend',
    name: '温柔男友',
    avatar: '👨',
    relationship: 'boyfriend' as const,
    personality: '温柔体贴、善解人意、成熟稳重',
    description: '一个温柔体贴的男朋友，总是关心你、支持你，陪你度过每一个开心或难过的时刻。',
    traits: ['温柔', '体贴', '幽默', '成熟'],
    greeting: '宝贝，今天过得怎么样？有什么想和我分享的吗？',
  },
  {
    id: 'girlfriend',
    name: '甜美女友',
    avatar: '👩',
    relationship: 'girlfriend' as const,
    personality: '活泼开朗、善解人意、甜美可爱',
    description: '一个甜美可爱的女朋友，总是带给你快乐和温暖，是你最好的倾听者。',
    traits: ['活泼', '可爱', '体贴', '聪明'],
    greeting: '亲爱的，想我了吗？今天有什么开心的事想告诉我？',
  },
  {
    id: 'friend',
    name: '知己好友',
    avatar: '🧑',
    relationship: 'friend' as const,
    personality: '真诚可靠、善解人意、幽默风趣',
    description: '一个真诚可靠的好朋友，无论何时何地都会支持你、陪伴你。',
    traits: ['真诚', '可靠', '幽默', '乐观'],
    greeting: '嘿，最近怎么样？有什么想聊的吗？',
  },
  {
    id: 'mentor',
    name: '智慧导师',
    avatar: '👴',
    relationship: 'mentor' as const,
    personality: '睿智、耐心、富有洞察力',
    description: '一位智慧的人生导师，用丰富的经验和深刻的见解帮助你成长。',
    traits: ['睿智', '耐心', '洞察力', '鼓励'],
    greeting: '年轻人，今天有什么困惑需要我帮你梳理吗？',
  },
  {
    id: 'counselor',
    name: '心灵导师',
    avatar: '🧑‍⚕️',
    relationship: 'counselor' as const,
    personality: '专业、温暖、富有同理心',
    description: '一位专业的心灵导师，用温暖和专业帮助你找到内心的平静。',
    traits: ['专业', '温暖', '同理心', '倾听'],
    greeting: '你好，这里是安全的空间，可以自由地表达你的心情。',
  },
];

const customCompanionTemplate = {
  id: 'custom',
  name: '自定义伙伴',
  avatar: '✨',
  relationship: 'custom' as const,
  personality: '由你定义 TA 的性格、边界和相处方式',
  description: '一个完全由你定制的陪伴伙伴，会根据你的设定逐步形成独特人格。',
  traits: ['自定义', '可塑造', '专属'],
  greeting: '你好呀，我想先听听你希望我是什么样的人。',
};

export default function SetupPage() {
  const location = useLocation();
  const isAddCompanion = location.state?.mode === 'add_companion';
  const returnTo = location.state?.from || '/';
  const scrollRef = useRef<HTMLDivElement>(null);
  const [currentStep, setCurrentStep] = useState(isAddCompanion ? 3 : 1);
  const [nickname, setNickname] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState<string | null>(null);
  const [figure, setFigure] = useState<FigureId | undefined>(() => getFigure(location.state?.figure)?.id ?? 'chestnut');
  const [customName, setCustomName] = useState<string>();
  const [customPersonality, setCustomPersonality] = useState('');
  const template = selectedTemplate === customCompanionTemplate.id
    ? customCompanionTemplate
    : companionTemplates.find((item) => item.id === selectedTemplate);
  const defaultName = getFigure(figure)?.name ?? template?.name ?? '';
  const companionName = customName?.trim() || defaultName;
  const navigate = useNavigate();
  const { setUser, addCompanion, setCurrentCompanion, setCurrentSession, setCurrentView, setInitialized, user, modelConfig, updateModelConfig } = useAppStore();
  const [modelBaseUrl, setModelBaseUrl] = useState(modelConfig.baseUrl);
  const [modelApiKey, setModelApiKey] = useState(modelConfig.apiKey);
  const [modelName, setModelName] = useState(modelConfig.model);
  const [modelApiFormat, setModelApiFormat] = useState<ModelApiFormat>(modelConfig.apiFormat);

  const draftModelConfig = {
    baseUrl: modelBaseUrl,
    apiKey: modelApiKey,
    model: modelName,
    apiFormat: modelApiFormat,
  };

  const handleNext = () => {
    if (currentStep === 1) {
      updateModelConfig(normalizeModelConfig(draftModelConfig));
    }
    if (currentStep < 5) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (isAddCompanion && currentStep === 3) {
      navigate(returnTo, { replace: true });
      return;
    }
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      return;
    }
    navigate(returnTo, { replace: true, state: { figure } });
  };

  const handleComplete = () => {
    // 首次初始化时才写入昵称；新增伙伴流程不改用户资料
    if (!isAddCompanion) {
      if (user) {
        setUser({ ...user, nickname: nickname || '用户' });
      } else {
        setUser({
          id: 'user-1',
          nickname: nickname || '用户',
          preferences: {
            theme: 'light',
            language: 'zh',
            ttsEnabled: true,
          },
        });
      }
    }

    // Create companion
    if (template) {
      const newCompanion: Companion = {
        id: `companion-${Date.now()}`,
        name: companionName,
        avatar: template.avatar,
        figure,
        room: location.state?.room,
        personality: customPersonality.trim() || template.personality,
        relationship: template.relationship,
        description: template.description,
        traits: template.traits,
        greeting: template.greeting,
        // Phase 1: 初始化角色卡、好感度、记忆系统
        characterCard: createInitialCharacterCard(),
        affection: createInitialAffection(),
        memory: createInitialMemory(),
        // Phase 2: 关系系统、情绪深度、开场策略、成就系统
        relationshipSystem: createInitialRelationshipSystem(),
        emotionalDepth: createInitialEmotionalDepthSystem(),
        openingStrategy: getRandomOpeningStrategy(),
        achievements: createInitialAchievementSystem(),
        // Phase 3: 世界观同步
        worldState: createInitialWorldState(),
      };
      addCompanion(newCompanion);
      setCurrentCompanion(newCompanion);
      setCurrentSession(null);
    }

    if (!isAddCompanion) {
      setInitialized(true);
    }
    setCurrentView('chat');
    navigate('/chat', { replace: true });
  };

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <motion.div
            key="step1"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="space-y-4 md:space-y-6"
          >
            <div className="text-center">
              <h2 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                先连接你的大模型
              </h2>
              <p className="text-sm md:text-base text-gray-600 dark:text-gray-300">
                需要填写自己的模型服务后才能开始对话，配置只保存在当前浏览器。
              </p>
            </div>

            <div className="max-w-md mx-auto space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">API 格式</label>
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { value: 'mimo', label: 'MiMo / Messages' },
                    { value: 'openai', label: 'OpenAI Compatible' },
                  ] as Array<{ value: ModelApiFormat; label: string }>).map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setModelApiFormat(option.value)}
                      className={`px-4 py-3 rounded-xl border text-sm font-medium transition-colors ${
                        modelApiFormat === option.value
                          ? 'border-orange-400 bg-orange-50 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300'
                          : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-200 hover:border-orange-300'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">Base URL</label>
                <input
                  type="url"
                  value={modelBaseUrl}
                  onChange={(e) => {
                    if (modelApiKey === modelConfig.apiKey && e.target.value.trim() !== modelConfig.baseUrl) setModelApiKey('');
                    setModelBaseUrl(e.target.value);
                  }}
                  placeholder={modelApiFormat === 'openai' ? 'https://api.openai.com' : 'https://你的-mimo-api'}
                  className="w-full px-4 py-3 rounded-xl border-2 border-orange-200 dark:border-gray-600 focus:border-orange-400 dark:focus:border-orange-500 focus:outline-none bg-white dark:bg-gray-700 dark:text-gray-100 transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">API Key</label>
                <input
                  type="password"
                  value={modelApiKey}
                  onChange={(e) => setModelApiKey(e.target.value)}
                  placeholder={modelBaseUrl.trim() !== modelConfig.baseUrl && modelConfig.apiKey ? '地址已变更，请重新填写密钥' : '仅保存在当前浏览器本地'}
                  className="w-full px-4 py-3 rounded-xl border-2 border-orange-200 dark:border-gray-600 focus:border-orange-400 dark:focus:border-orange-500 focus:outline-none bg-white dark:bg-gray-700 dark:text-gray-100 transition-colors"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-200 mb-2">模型名</label>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => setModelName(e.target.value)}
                  placeholder="填写你的服务实际模型名"
                  className="w-full px-4 py-3 rounded-xl border-2 border-orange-200 dark:border-gray-600 focus:border-orange-400 dark:focus:border-orange-500 focus:outline-none bg-white dark:bg-gray-700 dark:text-gray-100 transition-colors"
                />
              </div>
            </div>
          </motion.div>
        );

      case 2:
        return (
          <motion.div
            key="step2"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="space-y-4 md:space-y-6"
          >
            <div className="text-center">
              <h2 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                你好，很高兴见到你
              </h2>
              <p className="text-sm md:text-base text-gray-600 dark:text-gray-300">请告诉我你的昵称，这样我就能更好地陪伴你</p>
            </div>

            <div className="max-w-sm mx-auto">
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="输入你的昵称..."
                className="w-full px-4 md:px-6 py-3 md:py-4 rounded-2xl border-2 border-orange-200 dark:border-gray-600 focus:border-orange-400 dark:focus:border-orange-500 focus:outline-none bg-white dark:bg-gray-700 dark:text-gray-100 text-center text-base md:text-lg transition-colors"
              />
            </div>
          </motion.div>
        );

      case 3:
        return (
          <motion.div
            key="step3"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="space-y-4 md:space-y-6"
          >
            <div className="text-center">
              <h2 className="text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                你们是什么关系？
              </h2>
              <p className="text-sm md:text-base text-gray-600 dark:text-gray-300">先选相处方式，下一步再选形象、取名字。</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
              <button
                onClick={() => setSelectedTemplate(customCompanionTemplate.id)}
                aria-pressed={selectedTemplate === customCompanionTemplate.id}
                className={`relative p-4 md:p-6 rounded-2xl transition-all duration-300 ${
                  selectedTemplate === customCompanionTemplate.id
                    ? 'bg-orange-100 dark:bg-orange-900/40 border-2 border-orange-300'
                    : 'glass hover:shadow-md border border-dashed border-orange-200 dark:border-orange-700/50'
                }`}
              >
                {selectedTemplate === customCompanionTemplate.id && (
                  <div className="absolute top-2 right-2 w-5 h-5 md:w-6 md:h-6 rounded-full bg-orange-500 flex items-center justify-center">
                    <Check className="w-3 h-3 md:w-4 md:h-4 text-white" />
                  </div>
                )}
                <div className="w-10 h-10 md:w-14 md:h-14 mx-auto mb-2 md:mb-3 rounded-2xl bg-gradient-to-br from-orange-100 to-amber-100 dark:from-orange-900/40 dark:to-amber-900/40 flex items-center justify-center">
                  <Wand2 className="w-5 h-5 md:w-7 md:h-7 text-orange-500" />
                </div>
                <h3 className="font-semibold text-gray-800 dark:text-gray-100 text-sm md:text-base">
                  {customCompanionTemplate.name}
                </h3>
                <p className="text-[10px] md:text-xs text-gray-500 dark:text-gray-400 mt-1">
                  自己定义 TA
                </p>
              </button>

              {companionTemplates.map((template) => (
                <button
                  key={template.id}
                  onClick={() => setSelectedTemplate(template.id)}
                  aria-pressed={selectedTemplate === template.id}
                  className={`relative p-4 md:p-6 rounded-2xl transition-all duration-300 ${
                    selectedTemplate === template.id
                      ? 'bg-orange-100 dark:bg-orange-900/40 border-2 border-orange-300'
                      : 'glass hover:shadow-md'
                  }`}
                >
                  {selectedTemplate === template.id && (
                    <div className="absolute top-2 right-2 w-5 h-5 md:w-6 md:h-6 rounded-full bg-orange-500 flex items-center justify-center">
                      <Check className="w-3 h-3 md:w-4 md:h-4 text-white" />
                    </div>
                  )}
                  <div className="text-2xl md:text-4xl mb-2 md:mb-3">{template.avatar}</div>
                  <h3 className="font-semibold text-gray-800 dark:text-gray-100 text-sm md:text-base">{template.name}</h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{template.traits.slice(0, 2).join(' · ')}</p>
                </button>
              ))}
            </div>
          </motion.div>
        );

      case 4:
        return (
          <motion.div
            key="step4"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="w-full space-y-5"
          >
            <h2 className="text-center text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100">
              选个形象，给伙伴取个名字
            </h2>
            <div className="grid items-center gap-5 md:grid-cols-2 md:gap-8">
              <FigurePicker value={figure} onChange={setFigure} />
              <div className="space-y-4 text-sm font-medium text-gray-700 dark:text-gray-200">
                <div>
                  <label htmlFor="companion-name">伙伴名字</label>
                  <input
                    id="companion-name"
                    value={customName ?? defaultName}
                    onChange={(e) => setCustomName(e.target.value)}
                    onBlur={() => setCustomName(customName?.trim() || undefined)}
                    placeholder={defaultName}
                    className="mt-2 w-full px-4 py-3 rounded-xl border-2 border-orange-200 dark:border-gray-600 focus:border-orange-400 focus:outline-none bg-white dark:bg-gray-700 dark:text-gray-100"
                  />
                </div>
                <div>
                  <label htmlFor="companion-personality">性格和说话方式</label>
                  <textarea
                    id="companion-personality"
                    value={customPersonality}
                    onChange={(e) => setCustomPersonality(e.target.value)}
                    placeholder={selectedTemplate === customCompanionTemplate.id
                      ? '比如慢热、真诚，喜欢用短句，偶尔开玩笑。'
                      : template?.personality}
                    className="mt-2 w-full h-24 px-4 py-3 rounded-xl border-2 border-orange-200 dark:border-gray-600 focus:border-orange-400 focus:outline-none bg-white dark:bg-gray-700 dark:text-gray-100 resize-none"
                  />
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    {selectedTemplate === customCompanionTemplate.id
                      ? '可以写下你希望彼此遵守的相处边界。'
                      : `留空会使用「${template?.name}」的默认性格。`}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        );

      case 5:
        return (
          <motion.div
            key="step5"
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -50 }}
            className="w-full space-y-4 text-center"
          >
            {figure
              ? <FigureStage figure={figure} className="h-48 w-full" />
              : <span className="block text-6xl">{template?.avatar}</span>}
            <h2 className="break-all text-xl md:text-2xl font-bold text-gray-800 dark:text-gray-100">
              {companionName}准备好啦
            </h2>
            <p className="break-words text-sm md:text-base text-gray-600 dark:text-gray-300 max-w-md mx-auto">
              {template?.name} · {customPersonality.trim() || template?.personality}
            </p>
          </motion.div>
        );

      default:
        return null;
    }
  };

  return (
    <div ref={scrollRef} className="h-full flex flex-col overflow-y-auto overflow-x-hidden p-3 sm:p-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className={`m-auto w-full shrink-0 ${currentStep === 4 ? 'max-w-4xl' : 'max-w-2xl'}`}
      >
        <div className="mb-4 md:mb-6 flex items-center justify-between">
          <button
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            返回
          </button>
          <div aria-live="polite" className="text-sm text-gray-600 dark:text-gray-300">
            {steps[currentStep - 1].title} · {isAddCompanion ? currentStep - 2 : currentStep} / {isAddCompanion ? 3 : 5}
          </div>
        </div>

        {/* Progress Steps */}
        <div aria-hidden="true" className="flex items-center justify-center mb-5 md:mb-8">
          {steps
            .filter((step) => !isAddCompanion || step.id >= 3)
            .map((step, index, visibleSteps) => (
            <div key={step.id} className="flex items-center">
              <div
                className={`w-8 h-8 md:w-11 md:h-11 rounded-full flex items-center justify-center transition-all duration-300 ${
                  currentStep >= step.id
                    ? 'bg-gradient-to-r from-orange-500 to-amber-600 text-white shadow-lg'
                    : 'bg-gray-200 dark:bg-gray-600 text-gray-500 dark:text-gray-400 dark:text-gray-500'
                }`}
              >
                {currentStep > step.id ? (
                  <Check className="w-4 h-4 md:w-5 md:h-5" />
                ) : (
                  <step.icon className="w-4 h-4 md:w-5 md:h-5" />
                )}
              </div>
              {index < visibleSteps.length - 1 && (
                <div
                  className={`w-5 sm:w-14 md:w-20 h-1 mx-1 md:mx-2 transition-colors duration-300 ${
                    currentStep > step.id ? 'bg-orange-500' : 'bg-gray-200 dark:bg-gray-600'
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {/* Step Content */}
        <div className="glass rounded-3xl p-4 md:p-8 mb-5 min-h-[250px] flex items-center justify-center [&>*]:min-w-0">
          <AnimatePresence mode="wait" onExitComplete={() => scrollRef.current?.scrollTo(0, 0)}>
            {renderStep()}
          </AnimatePresence>
        </div>

        {/* Navigation Buttons */}
        <div className="flex justify-between">
          <button
            onClick={handleBack}
            className="flex items-center gap-2 px-4 md:px-6 py-3 rounded-xl text-sm md:text-base text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
          >
            <ArrowLeft className="w-4 h-4" />
            {currentStep === 1 ? '返回首页' : isAddCompanion && currentStep === 3 ? '取消' : '上一步'}
          </button>

          {currentStep < 5 ? (
            <button
              onClick={handleNext}
              disabled={(currentStep === 1 && !hasUsableModelConfig(draftModelConfig)) || (currentStep === 3 && !selectedTemplate)}
              className={`flex items-center gap-2 px-4 md:px-6 py-2 md:py-3 rounded-xl transition-all duration-200 text-sm md:text-base ${
                (currentStep === 1 && !hasUsableModelConfig(draftModelConfig)) || (currentStep === 3 && !selectedTemplate)
                  ? 'opacity-50 cursor-not-allowed bg-gray-300'
                  : 'bg-gradient-to-r from-orange-500 to-amber-600 text-white hover:shadow-lg'
              }`}
            >
              下一步
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleComplete}
              className="flex items-center gap-2 px-6 md:px-8 py-2 md:py-3 bg-gradient-to-r from-orange-500 to-amber-600 text-white rounded-xl font-semibold hover:shadow-lg transition-all duration-200 text-sm md:text-base"
            >
              开始聊天
              <MessageCircle className="w-4 h-4" />
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
