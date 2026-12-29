import { Skeleton } from "./ui/skeleton";

export const ProductSkeleton = () => {
  return (
    <div className="flex flex-col space-y-3 w-full max-w-[256px]">
      {/* Image Placeholder */}
      <Skeleton className="h-[170px] sm:h-[210px] md:h-[272px] w-full rounded-xl bg-[#1F1F1F]" />
      
      {/* Text Details Placeholder */}
      <div className="space-y-2 px-1">
        {/* Title */}
        <Skeleton className="h-5 w-3/4 bg-[#1F1F1F] rounded" />
        {/* Price */}
        <Skeleton className="h-4 w-1/4 bg-[#1F1F1F] rounded" />
      </div>

      {/* Button Placeholder */}
      <Skeleton className="h-10 md:h-[45px] w-full rounded-lg bg-[#1F1F1F] mt-1" />
    </div>
  );
};
