import { PageHeader } from '../components/common';

export function DonatePage() {
  return (
    <div className="flex flex-col gap-5 flex-1">
      <PageHeader title="赞赏" subtitle="如果你喜欢本产品的话，可以对作者进行投喂鼓励一下！" />

      <div className="bg-bg rounded-xl border border-border-light p-8 flex-1 flex items-center justify-center">
        <div className="grid grid-cols-2 gap-10 w-full max-w-[600px]">
          <div className="text-center">
            <div className="w-full bg-bg-secondary rounded-2xl overflow-hidden flex items-center justify-center p-5">
              <img src="/donate/alipay.png" alt="支付宝" className="w-full h-auto object-contain" />
            </div>
            <p className="text-sm text-text-secondary mt-3 font-medium">支付宝</p>
          </div>
          <div className="text-center">
            <div className="w-full bg-bg-secondary rounded-2xl overflow-hidden flex items-center justify-center p-5">
              <img src="/donate/wechat.png" alt="微信支付" className="w-full h-auto object-contain" />
            </div>
            <p className="text-sm text-text-secondary mt-3 font-medium">微信支付</p>
          </div>
        </div>
      </div>
    </div>
  );
}
